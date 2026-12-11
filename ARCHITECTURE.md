# 架构设计说明：布局协调、抗更新韧性与零残留卸载

本文档记录 `antigravity-mbcc-shalom-skin` 如何同时满足三项核心工程目标：
1. **与 Antigravity 2.0 原生三栏布局协调**
2. **高度兼容未来版本升级（抗更新）**
3. **随时可停用、可零残留卸载（可不用、可用）**

---

## 1. 与 Antigravity 原生布局的协调策略

- **绝不篡改几何尺寸与拖拽骨架**：`packages/cdp-skin-kit/core/theme.css` 仅对语义区域应用色彩、发丝边框、水印、遮罩和滚动条细化，**绝不覆写** `width`、`grid-template-columns`、`flex-basis` 或原生侧栏拖拽手柄，确保 Antigravity 左侧栏缩放/折叠、居中聊天区与右侧辅屏自由伸缩完全顺滑。
- **受保护容器隔离（Protected Containers）**：`selector-registry.js` 内置受保护列表（`[role='dialog']`、`[role='menu']`、`[role='listbox']`、`[role='tooltip']`、`iframe`、`.monaco-editor`、`canvas.xterm-link-layer`），绝不向弹窗、代码编辑器、终端或内嵌 iframe 误打地标或注入遮罩。
- **克制的层级（z-index）**：局徽水印固定在 `z-index: 1` 且 `pointer-events: none`；环境粒子在 `z-index: 2` 且 `pointer-events: none`；浮动控制按钮保持低干扰层级，确保原生审批弹窗和菜单始终处于最顶层可点击状态。
- **右侧辅屏走官方 MCP App 通道**：将重交互的「黑石英 3D 核 + 狄斯城态势图 + 留声机 + 局长配置」做在官方 `aux_pane` / `global` MCP App 插件中，由宿主原生管理面板展开、停靠与明暗主题同步（`ui/notifications/host-context-changed`），彻底避免硬塞右侧栏导致与原生辅屏打架。

---

## 2. 抗版本更新（Upgrade Resilience）机制

借鉴此前审计社区 DSH 皮肤时发现的痛点（硬编码打包哈希类名在一次前端构建后即大面积失效），本工程采用四重防线：

1. **零哈希类名依赖**：所有皮肤规则只绑定到 `data-mbcc-landmark="..."` 语义属性，彻底与打包器生成的混淆类名解耦。
2. **3 层渐进降级选择器注册表 (`selector-registry.js`)**：
   - **Tier 1（最高优先）**：用户热修复文件 `config/selectors.user.json`（Antigravity 大改版时只需填一行新选择器，无需改代码）。
   - **Tier 2**：稳定语义属性（`data-testid`、`aria-label`、`role`）。
   - **Tier 3**：HTML5 语义结构回退（`main`、`aside`、`header`、`form`）。
3. **静默优雅降级 + 健康自检**：任一地标未匹配时绝不抛错、绝不阻塞界面；用户随时可点击浮动面板中的「DOM 自检」或运行 `node scripts/cli.mjs cdp-diagnose --port 9222` 查看 `coreMatched/coreTotal` 命中状态。
4. **用户配置与自定义素材隔离**：用户覆盖配置（`config/theme.user.json`、`config/selectors.user.json`）及 `assets/user-art/` 下的额外个人自定义素材均已写入 `.gitignore`，升级核心代码时不会覆盖个人偏好配置。

---

## 3. 可随时开关与零残留卸载（Reversibility）

- **毫秒级一键暂停（无需重启）**：全部皮肤 CSS 均严格限定在 `html[data-mbcc-shalom="on"]:not([data-mbcc-paused="true"])` 作用域下。点击右下角 `S-017` 按钮里的「暂停皮肤」或运行 `--toggle`，仅需切换一个 `data-mbcc-paused="true"` 属性即可瞬间回到 100% 原版视觉，同时保留所有个性化设置。
- **幂等挂载与零泄漏销毁（`WeakMap` + `data-mbcc-owned`）**：
  - `mountSkin(doc)` 以 `WeakMap<Document, Instance>` 管理单实例，重复挂载自动复用并更新配置，绝不产生双份样式表或重复画布。
  - `disposeSkin(doc)` 会系统性断开 `MutationObserver`、取消全部 `requestAnimationFrame` 与 `setTimeout/setInterval`、关闭 `AudioContext`、移除全部事件监听器、删除所有 `[data-mbcc-owned="true"]` 节点及 `<html>`/地标上的 `data-mbcc-*` 属性，实现真正的零泄漏卸载（已由 `tests/test-runtime-lifecycle.mjs` 自动化断言）。
- **本地回环安全锁**：`cdp-controller.mjs` 严格校验主机名仅允许 `127.0.0.1`、`localhost` 或 `::1`，且永不触碰 `app.asar` 或任何远端地址。
