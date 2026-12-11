# Antigravity MBCC × Shalom (`MBCC-S-017`)

适配 **Google Antigravity 2.0+（实测 2.39）** 的《无期迷途》MBCC × 瑟琳主题皮肤与 MCP App 副屏插件。

[![License: MIT](https://img.shields.io/badge/License-MIT-9e1d33.svg)](./LICENSE)
[![Node.js >= 22](https://img.shields.io/badge/Node.js-%3E%3D22.0.0-8c5876.svg)](https://nodejs.org/)
[![Dependencies: 0](https://img.shields.io/badge/Dependencies-0-4b223c.svg)](#功能概览)
[![Tests: 43 Passed](https://img.shields.io/badge/Tests-43%20Passed-6e86e6.svg)](#目录结构与测试)

---

## 效果预览

<p align="center">
  <img src="./docs/screenshots/04-workbench-dark.webp" alt="暗色主界面" width="100%" />
  <br />
  <sub>暗色主界面：左侧栏立绘与局长工牌、顶栏黑石英状态胶囊、工作区局徽水印与对话样式</sub>
</p>

### 开机 / 休眠动画与待机页

| 开机自检与代码瀑布流 | 开机立绘、3D 黑石英与语音字幕 |
| :---: | :---: |
| ![开机自检与代码瀑布流](./docs/screenshots/01-boot-selfcheck-waterfall.webp) | ![开机立绘与字幕](./docs/screenshots/02-boot-shalom-cinema.webp) |
| **休眠四瓣花动画** | **新对话待机页（点击局徽可听轻哼）** |
| ![休眠花海动画](./docs/screenshots/03-shutdown-blossom-sea.webp) | ![新对话待机页](./docs/screenshots/06-standby-seal-card.webp) |

### 亮色主题与 MCP App 副屏

<p align="center">
  <img src="./docs/screenshots/05-workbench-light.webp" alt="亮色主界面" width="100%" />
  <br />
  <sub>亮色主界面</sub>
</p>

<table align="center">
  <tr>
    <td align="center"><strong>MCP 副屏 · 暗色</strong></td>
    <td align="center"><strong>MCP 副屏 · 亮色</strong></td>
  </tr>
  <tr>
    <td align="center"><img src="./docs/screenshots/07-mcp-sidecar-dark.webp" alt="MCP 副屏暗色" width="340" /></td>
    <td align="center"><img src="./docs/screenshots/08-mcp-sidecar-light.webp" alt="MCP 副屏亮色" width="340" /></td>
  </tr>
</table>

---

## 功能概览

项目由两部分组成，可按需单独启用，也可联动使用：

1. **主窗口皮肤（`packages/cdp-skin-kit/`）**
   - **外观**：暗色 / 亮色两套配色，左侧栏支持显示立绘与局长工牌，工作区带局徽水印与网格，右下角提供 `S-017 · SKIN` 控制面板与 `⏻` 休眠按钮。
   - **开机与休眠动画**：冷启动时播放局徽绘制、自检瀑布流、线条到彩图（支持在控制面板切换为剪影模式）的开机过场；点击 `⏻` 可进入四瓣花休眠画面；新对话页显示局徽待机卡。全程可按 `ESC` 跳过，并遵循系统减弱动态设置。
   - **3 轨内置语音**：包含开机（`6.59s`）、休眠（`11.17s`）与待机轻哼（`17.45s`，点击待机页局徽触发），三个通道可在控制面板独立开关和试听。
   - **顶栏黑石英状态胶囊**：自动检测当前工作区状态（静默 / 生成中 / 待审批），点击可手动切换，并与右侧 MCP 副屏同步状态和明暗主题。
2. **MCP App 副屏插件（`packages/mcp-sidecar-app/`）**
   - 按 Antigravity 官方插件协议实现的右侧辅屏（`aux_pane` / `global`），包含 3D 黑石英、可切换的日常台词、狄斯城六区态势图、局长代号持久化（写入 `${PLUGIN_DATA}/state.json`）以及 Web Audio 合成背景音。
3. **实现特点**
   - 纯 Node.js（`>= 22`）实现，无第三方 npm 依赖，无需 `npm install`。
   - 不修改 `Antigravity.exe` 和 `app.asar`；CDP 仅允许本地回环地址（`127.0.0.1` / `localhost` / `::1`），无外部联网请求或遥测。
   - 主窗口皮肤核心代码不使用 `innerHTML`（兼容 Trusted Types），支持一键暂停回到原版，以及彻底卸载清理。更多实现细节见 [ARCHITECTURE.md](./ARCHITECTURE.md)。

---

## 安装与使用

### 环境要求
- **Node.js `>= 22.0.0`**
- **Google Antigravity 2.0+**（实测版本：`2.39`）
- **平台说明**：`launch-mbcc.cmd`、`launch`、`shortcut` **仅支持 Windows**；核心构建（`build`）、测试（`test`）、CDP 注入（`cdp-*`）和 MCP 副屏插件（`plugin-install`）支持跨平台，macOS / Linux 用法见下方 [FAQ](#常见问题)。

### 1. 克隆并构建
```powershell
git clone https://github.com/zealous1219/antigravity-mbcc-shalom-skin.git
cd antigravity-mbcc-shalom-skin

node scripts/cli.mjs build
```
> 仓库已附带默认侧栏立绘（`assets/user-art/sidebar-skin.jpg`）、地形底图、开/关机图层与 3 段语音，构建后可直接使用；立绘也可随时自行替换或删除。

### 2. 启动主窗口皮肤（Windows）
直接双击根目录的 **[`launch-mbcc.cmd`](./launch-mbcc.cmd)**，或运行 `node scripts/cli.mjs launch`：
- **首次冷启动**：以本地 9222 调试端口启动 Antigravity，并播放一次开机动画（默认附带 `--autoplay-policy=no-user-gesture-required` 以便自动播放开机语音，可加 `--strict-autoplay` 关闭）。
- **已开启调试口时**：直接静默热加载最新皮肤，不重播开机动画。

> **注意**：如果 Antigravity 已经在普通模式（未开 9222 端口）运行，启动脚本会询问是否关闭并重启。关闭时会先尝试正常退出，超时后会执行 `taskkill /IM Antigravity.exe /T /F` 强制结束进程——**确认重启或使用 `--restart` 前请先保存工作**。

如需在桌面创建单独的快捷方式（仅 Windows，不覆盖原版快捷方式）：
```powershell
node scripts/cli.mjs shortcut --dry-run   # 预演检查
node scripts/cli.mjs shortcut             # 创建 "Antigravity (MBCC).lnk"
```

### 3. 安装 MCP App 副屏插件（可选）
```powershell
node scripts/cli.mjs plugin-install --dry-run   # 预览目标文件，不写入目录
node scripts/cli.mjs plugin-install             # 安装至 ~/.gemini/config/plugins/mbcc-shalom-console
```
安装后在 Antigravity 的 **Plugins Manager** 中启用 `MBCC × Shalom 协同终端`，或在对话里输入「打开 MBCC 017 协同观测副屏」即可打开。

### 4. 暂停与卸载
```powershell
# 临时关闭：点击右下角 "S-017 · SKIN" -> "暂停皮肤" 即可回到原版样式

# 彻底卸载主窗口皮肤
node scripts/cli.mjs cdp-restore --port 9222

# 验证主窗口无残留（确认返回 mounted: false 且 ownedNodeCount: 0）
node scripts/cli.mjs cdp-diagnose --port 9222

# 卸载 MCP 副屏插件（移除 ~/.gemini/config/plugins/mbcc-shalom-console）
node scripts/cli.mjs plugin-uninstall

# 删除桌面快捷方式（仅 Windows）
node scripts/cli.mjs shortcut --remove
```

---

## 常用命令

Windows 下推荐统一用 `node scripts/cli.mjs`，不受 PowerShell `AllSigned` 执行策略限制：

| 命令 | 说明 |
| :--- | :--- |
| `node scripts/cli.mjs build` | 构建主窗口皮肤 bundle 与 MCP 副屏单文件 HTML |
| `node scripts/cli.mjs test` | 运行全部自动化测试（等价于 `node --test tests/*.mjs`） |
| `node scripts/cli.mjs preview` | 输出当前存在的本地静态预览文件路径（如 `ui/dist/app.html`） |
| `node scripts/cli.mjs launch` | （仅 Windows）启动或热重载 Antigravity（支持 `--play-boot` / `--no-boot` / `--restart` / `--rebuild` / `--check` / `--strict-autoplay` / `--port <N>` / `--exe <路径>`） |
| `node scripts/cli.mjs shortcut` | （仅 Windows）创建或移除桌面快捷方式（支持 `--dry-run` / `--name "<名称>"` / `--remove`） |
| `node scripts/cli.mjs plugin-install` | 安装 MCP 副屏插件（支持 `--dry-run` / `--plugins-root <目录>`） |
| `node scripts/cli.mjs plugin-uninstall` | 卸载 MCP 副屏插件（支持 `--dry-run`） |
| `node scripts/cli.mjs cdp-dry-run --port 9222` | 离线检查 CDP 配置（不联网、不改窗口） |
| `node scripts/cli.mjs cdp-apply --port 9222 [--play-boot]` | 手动注入或刷新皮肤 |
| `node scripts/cli.mjs cdp-toggle --port 9222` | 暂停 / 恢复皮肤 |
| `node scripts/cli.mjs cdp-diagnose --port 9222` | 查看地标命中健康度、注入节点数与黑石英状态 |
| `node scripts/cli.mjs cdp-inspect --port 9222 [--tag chat]` | 导出脱敏后的 DOM 结构快照（已剥离会话标题、URL 参数、UUID 与本地用户目录）到 `packages/cdp-skin-kit/dist/`，用于新版本适配或提 Issue |
| `node scripts/cli.mjs cdp-restore --port 9222` | 卸除主窗口皮肤并清理全部样式、节点与监听器 |

> `scripts/` 目录中另附 `skin-cli.ps1`、`install-mcp-plugin.ps1`、`uninstall-mcp-plugin.ps1` 作为可选 PowerShell 脚本。

---

## 自定义配置与版本适配

1. **更换侧栏立绘**：直接替换 `assets/user-art/sidebar-skin.jpg`（支持 `.jpg` / `.jpeg` / `.png` / `.webp`，上限 `8 MiB`，说明见 [assets/user-art/README.md](./assets/user-art/README.md)），然后运行 `node scripts/cli.mjs build` 并热重载。删除该图片或把控制面板透明度拉到 `0` 则显示纯渐变底色。
2. **修改默认配置**：新建 `config/theme.user.json`（已 `.gitignore`），写入需要覆盖的项即可合并到 [config/theme.default.json](./config/theme.default.json)：
   ```json
   {
     "mode": "dark",
     "chiefCallsign": "CHIEF · SHP-13",
     "features": {
       "shalomStageStyle": "noir",
       "ambientParticles": "blossom",
       "voiceBoot": true,
       "voiceShutdown": true,
       "voiceIdle": true
     }
   }
   ```
3. **Antigravity 更新后适配**：如果客户端更新导致部分区域没生效（右下角控制面板显示 `降级`），运行 `node scripts/cli.mjs cdp-inspect --port 9222` 查看当前 DOM 结构，复制 [config/selectors.user.example.json](./config/selectors.user.example.json) 为 `config/selectors.user.json` 填入新选择器，再执行 `node scripts/cli.mjs build` 即可。

---

## 目录结构与测试

```text
antigravity-mbcc-shalom-skin/
├── .gitattributes                 # 行尾与二进制文件规则（.cmd/.ps1 保持 CRLF）
├── launch-mbcc.cmd                # Windows 一键启动 / 热载入口
├── LICENSE                        # MIT 协议与素材权属说明
├── ARCHITECTURE.md                # 布局协调、抗更新与卸载设计说明
├── assets/
│   ├── crest/                     # 手工复刻的 MBCC 矢量局徽 (mbcc-crest.svg / mbcc-logo-square.svg)
│   ├── maps/                      # AI 辅助生成的非官方狄斯城地形底图 (discity-terrain.jpg)
│   ├── user-art/                  # 侧栏默认立绘 (sidebar-skin.jpg，可自行替换)
│   ├── vision/                    # 内嵌 8 张 WebP 图层的预烘焙单文件 (v2-cinema-layers.json)
│   └── voice/                     # 3 轨内置语音 (.m4a)
├── config/                        # 默认配置、3 层语义选择器表及用户覆写示例
├── docs/screenshots/              # README 展示截图 (WebP)
├── packages/
│   ├── cdp-skin-kit/              # 主窗口皮肤引擎与本地 CDP 控制器
│   └── mcp-sidecar-app/           # 官方规范 MCP App 副屏插件
├── scripts/                       # 统一 CLI、Windows 启动器、快捷方式与 PS1 脚本
└── tests/                         # 6 个测试文件，共 43 项自动化测试
```

> 本地开发过程文件（静态原型、录屏、中间参考图及 `dist/` 构建产物）均在 `.gitignore` 中排除，不包含在仓库内。`v2-cinema-layers.json` 内保留的源文件名字段仅为构建溯源记录，运行时不依赖原图。

运行构建与测试：
```powershell
node scripts/cli.mjs build
node --test tests/*.mjs
```

---

## 常见问题

1. **提示找不到 `Antigravity.exe`？**
   用 `--exe` 指定路径或设置环境变量 `ANTIGRAVITY_EXE`：
   ```powershell
   node scripts/cli.mjs launch --exe "D:\Apps\Antigravity\Antigravity.exe"
   ```
2. **9222 端口被占用怎么办？**
   所有 `launch` 和 `cdp-*` 命令都支持 `--port <端口号>`（如 `--port 9223`）。
3. **冷启动超时，提示检测不到页面目标？**
   Antigravity 关闭主窗口后可能仍留在右下角托盘，新启动的进程会直接复用旧进程而忽略调试端口参数。请先右键系统托盘彻底退出 Antigravity（保存好工作后再重开），然后重新运行 `launch-mbcc.cmd`。
4. **客户端升级后部分样式失效怎么办？**
   打开右下角 `S-017 · SKIN` 检查右上角是否显示 `DOM: 核心 4/4 (正常)`。若显示 `降级`，运行 `node scripts/cli.mjs cdp-inspect --port 9222` 导出脱敏快照，在 `config/selectors.user.json` 中补充新选择器后重新 `build`，也可以把快照贴到 Issue 反馈。
5. **如何确认卸载干净？**
   执行 `node scripts/cli.mjs cdp-restore --port 9222` 后，运行 `node scripts/cli.mjs cdp-diagnose --port 9222`，确认返回 `mounted: false` 且 `ownedNodeCount: 0`；卸载副屏插件后确认 `~/.gemini/config/plugins/mbcc-shalom-console` 目录已被删除。
6. **macOS / Linux 怎么用？**
   - MCP 副屏直接运行 `node scripts/cli.mjs build` 和 `node scripts/cli.mjs plugin-install` 即可；
   - 主窗口皮肤请手动带 `--remote-debugging-port=9222 --autoplay-policy=no-user-gesture-required` 启动 Antigravity，然后运行 `node scripts/cli.mjs cdp-apply --port 9222 --play-boot`。

---

## 开源协议与素材说明

- **代码协议（MIT）**：本仓库原创代码、样式表、构建与测试脚本基于 [MIT License](./LICENSE) 开源。
- **游戏素材权属（不适用 MIT）**：仓库附带的 3 轨语音（`assets/voice/*.m4a`）、默认侧栏立绘（`assets/user-art/sidebar-skin.jpg`）及预烘焙角色图层（`assets/vision/v2-cinema-layers.json`）源自《无期迷途》（*Path to Nowhere*），版权归自意网络 / AISNO Games 所有，仅用于非商业个人同人交流与桌面美化，禁止商用或付费打包分发。
- **矢量复刻与 AI 辅助素材**：
  - `assets/crest/mbcc-crest.svg`、`packages/mcp-sidecar-app/assets/logo.svg` 与 `packages/cdp-skin-kit/core/crest-svg.js`（含 `MINOS BUREAU OF CRISIS CONTROL` 铭文）为原著作权方局徽标识的手工同人矢量复刻；
  - `assets/maps/discity-terrain.jpg` 为 AI 辅助生成的非官方地形底图。
- **版权联系**：如原著作权方要求移除任何素材，请通过 [GitHub Issues](https://github.com/zealous1219/antigravity-mbcc-shalom-skin/issues) 或联系维护者 `zealous1219`，收到后会第一时间处理。
- **独立声明**：本项目为个人同人作品，与 Google / Antigravity 官方无关联。
