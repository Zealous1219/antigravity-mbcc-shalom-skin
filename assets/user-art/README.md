# 侧栏与可选美术素材目录（`assets/user-art/`）

本目录用于存放皮肤在构建期自动内联的侧栏立绘与可选自定义贴图：

- 为保证克隆仓库后可开箱体验完整成品视觉，默认侧栏立绘 **`sidebar-skin.jpg`**（《黯夜同行》皮肤）通过 `.gitignore` 白名单随仓提供；
- 放入本目录的**其余个人图片**（如 `portrait.*`、`discity-map.*` 或其他自定义图片）均默认被 `.gitignore` 忽略，不参与 Git 提交。

## 支持的自动识别文件名

将图片放入本目录并重新运行 `node scripts/cli.mjs build` 后即可自动生效：

| 文件名 | 用途 | 缺失时的优雅降级行为 |
| :--- | :--- | :--- |
| `sidebar-skin.jpg` / `.png` / `.webp` | 左侧栏纵贯背景皮肤（默认已随仓内置 `sidebar-skin.jpg`，可直接替换或删除） | 自动回退为纯净的黑曜梅炭渐变侧栏底色 |
| `portrait.jpg` / `.png` / `.webp` | 可选自定义立绘扩展槽 | 自动保持纯净 3D 旋转黑石英晶体视图 |
| `discity-map.jpg` / `.png` / `.webp` | 覆盖默认的狄斯城战术地形底图 | 自动回退至 `assets/maps/discity-terrain.jpg` |

## 校验规则与版权提醒
* `art-loader.js` 仅接受 `.png` / `.jpg` / `.jpeg` / `.webp` / `.svg` 格式，单张上限 **8 MiB**，防止误将超大图片内联拖慢桌面端启动。
* 游戏衍生立绘版权归原著作权方（自意网络 / AISNO Games）所有，仅供非商用同人学习与个人桌面美化使用，切勿商用或付费打包分发。
