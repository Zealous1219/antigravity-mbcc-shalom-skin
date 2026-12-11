# MBCC × Shalom 官方规范 MCP App 副屏插件 (`mbcc-shalom-console`)

本目录是一个 **100% 遵循 Antigravity 官方插件与 MCP App 规范** 的独立侧边副屏（Auxiliary Pane / Global Sidecar）插件，**不修改客户端任何文件，抗版本更新能力最强，且支持随时在 Plugins Manager 中一键开关或卸载**。

## 核心能力
- **官方入口挂载**：通过 `open_mbcc_terminal` 工具的 `_meta["com.google.antigravity/ui"].entrypoints` 挂载到 Antigravity 右侧辅屏（`aux_pane`）及全局侧栏（`global`），所有参数均为可选以兼容 `{}` 零参启动。
- **单文件零外链 UI**：`ui/dist/app.html` 完全内联 CSS/JS 与 Base64 地形图（体积远低于 10 MiB 限制），严格兼容官方沙箱 `default-src 'none'` CSP，零外部 CDN 依赖。
- **自动明暗与黑石英双向联动**：通过标准 `ui/initialize`、`ui/notifications/host-context-changed` 与宿主主题自动同步，并支持与轨道 1 主窗口顶栏黑石英胶囊通过 `postMessage` 实时双向同步姿态与暗/亮色模式。
- **状态持久化**：由于 iframe 内 `localStorage` 会随会话释放，本插件通过 `update_chief_profile` 将局长代号、狄斯城监测区域、黑石英姿态原子持久化到 `${PLUGIN_DATA}/state.json`。

## 构建、安装与卸载
推荐使用跨策略统一的 Node CLI（在项目根目录执行，不受 Windows PowerShell `AllSigned` 执行策略限制）：

```powershell
# 1. 构建单文件 UI（同时构建轨道 1 与轨道 2 产物）
node scripts/cli.mjs build

# 2. 预演安装（仅预览目标文件，不改动 ~/.gemini/config/）
node scripts/cli.mjs plugin-install --dry-run

# 3. 执行安装
node scripts/cli.mjs plugin-install

# 4. 随时零残留卸载
node scripts/cli.mjs plugin-uninstall
```

> 注：若本机未限制 PowerShell 脚本执行，也可按需使用 `scripts/install-mcp-plugin.ps1` 与 `scripts/uninstall-mcp-plugin.ps1` 辅助脚本。
