# 织径 TrailWeave

[中文](#zh) · [English](#en) · [多平台编译指南 / Build Guide](docs/BUILDING.md) · [Windows 构建手册](docs/WINDOWS_MIGRATION.md) · [贡献指南](CONTRIBUTING.md) · [安全政策](SECURITY.md) · [MIT License](LICENSE)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

<a id="zh"></a>

## 中文说明

织径 TrailWeave 是一款面向山地车、徒步和公路骑行的本地路线规划工具。它把 GPX / FIT 参考轨迹作为独立图层展示，由你手工描绘、连接和编辑路线，**不自动寻路，也不自动拼接轨迹**。

界面采用米白亚麻、苔藓绿与赤陶色的暖色山野配色，支持 **中文 / English** 切换并记忆选择。所有路线文件都在本机读取，不会上传到服务器；卫星图、街道图和地名叠加瓦片需要联网加载。

### 获取与安装

本仓库为纯源码仓库，不直接提交编译好的二进制文件。发布者如果提供预编译安装包，会发布在 GitHub **Releases** 页面；也可以直接克隆本仓库，按下方命令在本地构建。

自行构建的 macOS 包默认使用 ad-hoc 签名（未使用 Apple Developer ID 签名或公证），适合本机使用。首次打开如提示无法验证开发者，请在“应用程序”中右键 **TrailWeave → 打开**；如需分发给其他用户，建议配置正式代码签名与公证，详见[多平台编译指南](docs/BUILDING.md)。

最低 macOS 版本为 12.0，支持 Apple Silicon 与 Intel（Intel / Universal 构建方式见编译指南）。

### 功能与用法

1. **底图**：默认 Esri 卫星影像，可切换 OpenStreetMap 街道图；卫星模式下可开关地名与参考路径叠加层。
2. **导入 GPX / FIT**：点击导入按钮选择文件，或把 `.gpx` / `.fit` 文件拖到地图上。GPX 中每个 `<trk>` 和 `<rte>` 成为独立参考图层；FIT 优先使用 GPS 记录点（没有时回退到航点），超过 5 分钟的时间间隔会拆成独立分段。
3. **图层管理**：显示/隐藏、改颜色、重命名、缩放到图层范围或删除图层。
4. **手绘工具**：
   - **绘制 (D)**：点击地图追加点；未选手绘图层时自动新建。
   - **编辑 (E)**：拖动节点移动；点击中点插入；右键节点或选中后按 `Delete` 删除。
   - **平移 (P)**：只移动和缩放地图，不添加节点。
   - **撤销**：按钮或 `Cmd/Ctrl+Z`；**反转方向** 从另一端继续绘制；**清空** 可撤销。
5. **导出 GPX**：单个手绘卡片可单独导出；底部按钮可把所有非空手绘图层导出到一个 `.gpx`。桌面版弹出原生“另存为”窗口。
6. **自动保存与草稿迁移**：手绘图层、颜色、可见性和地图视角自动保存在本机应用存储中；旧版 `Route Workshop` 的本地草稿会自动读取。导入的参考文件只保留在当前会话，重开应用后需重新导入。
7. **示例**：点击“加载示例图层”（使用内置生成的虚构轨迹，不包含个人数据），或在浏览器模式下打开 `http://127.0.0.1:8765/?demo=1`。

### 编译不同平台版本

完整步骤、系统依赖、交叉编译注意事项和签名说明见 **[docs/BUILDING.md](docs/BUILDING.md)**。常用入口如下：

| 目标 | 命令（在目标系统或指定构建环境中运行） | 主要产物 |
| --- | --- | --- |
| macOS 本机架构 `.app` + `.dmg` | `npm run build:mac` | `src-tauri/target/release/bundle/` |
| macOS Universal 2（arm64 + x86_64） | `npm run build:mac:universal`（需先添加两个 Rust targets） | `src-tauri/target/universal-apple-darwin/release/bundle/` |
| Windows NSIS `.exe` + MSI `.msi` | `npm run build:win` | `src-tauri/target/release/bundle/` |
| Linux `.deb` / `.rpm` / `.AppImage` | `npm run build:linux` | `src-tauri/target/release/bundle/` |

桌面打包前先安装 Node.js 22 LTS、stable Rust 和对应系统依赖，并执行 `npm ci`。Tauri 构建前会自动把前端复制到 `dist/`。

Windows 首次迁移建议直接交给 agent 按 **[docs/WINDOWS_MIGRATION.md](docs/WINDOWS_MIGRATION.md)** 执行，文档包含 VBSCRIPT/MSI 依赖检查、安装后验收和故障排查。

### 无打包运行与测试

#### 浏览器本地预览

- macOS：双击 `start.command` 或执行 `./start.sh`。
- Linux：`./start.sh`。
- Windows：
  ```powershell
  py -m http.server 8765 --bind 127.0.0.1
  ```

访问 `http://127.0.0.1:8765`。浏览器版使用标准文件下载，不需要 Rust。

#### 桌面开发模式

需要 Node.js 22 LTS、Rust stable 和平台编译工具（macOS 需 Xcode Command Line Tools）：

```bash
npm ci
npm run tauri dev
```

#### 自动化测试

```bash
npx playwright install chromium
npm test
```

测试覆盖 GPX/FIT 解析、距离与 GPX 往返、绘制/编辑/撤销、图层显示与颜色、底图切换、中英切换和桌面原生保存桥接。

### 工程结构

- 前端是零构建的 HTML / CSS / ES Modules，Leaflet 在 `vendor/` 本地；FIT 解码器（`js/fit.js`）为本项目独立实现并按 MIT 许可发布，不打包第三方专有 SDK。
- `js/i18n.js` 存放中英文字典和语言状态。
- Tauri 2 工程在 `src-tauri/`；`src-tauri/src/lib.rs` 提供原生 `save_gpx` 命令，浏览器环境自动回退到 Blob 下载。
- `app.withGlobalTauri: true` 暴露 Tauri invoke 接口，`dragDropEnabled: false` 让 HTML5 文件拖放直接交给前端。
- 图标源文件为 `assets/icon.svg`，桌面图标在 `src-tauri/icons/`。
- `scripts/prepare-frontend.mjs` 把桌面构建所需静态文件复制到 `dist/`。

---

<a id="en"></a>

## English Guide

TrailWeave (织径) is a local route-planning tool for mountain biking, hiking, and road cycling. GPX and FIT reference tracks are displayed as independent layers while you hand-draw, connect, and edit routes. It **does not auto-route or automatically join tracks**.

The interface uses a warm mountain palette of linen off-white, moss green, and terracotta, and switches between **中文 and English** while remembering your choice. Route files are read locally and are never uploaded to a server. Satellite imagery, street maps, and label overlays require an internet connection.

### Getting and Installing

This repository contains source code only; compiled binaries are not committed to git. If the maintainer publishes prebuilt packages, they are attached to GitHub **Releases**. You can also clone this repository and build locally using the commands below.

Local macOS builds use ad-hoc signing by default (no Apple Developer ID certificate or notarization), which is fine for your own machine. On first launch, if macOS cannot verify the developer, right-click **TrailWeave → Open** in Applications. For distribution to other users, configure proper code signing and notarization as described in the [Multi-Platform Build Guide](docs/BUILDING.md).

Minimum macOS version is 12.0, with Apple Silicon and Intel support (see the build guide for Intel and Universal builds).

### Features and Workflow

1. **Basemaps**: Esri World Imagery by default, with OpenStreetMap streets as an alternative. Satellite mode can toggle place-name and reference-path overlays.
2. **GPX / FIT import**: use the import button or drag `.gpx` / `.fit` files onto the map. Each GPX `<trk>` and `<rte>` becomes its own reference layer. FIT files prefer recorded GPS track points (falling back to course points when needed) and split segments across timer gaps longer than 5 minutes.
3. **Layer management**: toggle visibility, change colors, rename, zoom to a layer, or remove layers.
4. **Drawing tools**:
   - **Draw (D)**: click the map to append points; creates a drawing layer automatically if none is active.
   - **Edit (E)**: drag vertices to move them; click midpoints to insert; right-click a vertex or select it and press `Delete` to remove it.
   - **Pan (P)**: pan and zoom the map without adding points.
   - **Undo**: button or `Cmd/Ctrl+Z`; **Reverse** lets you extend from the other end; **Clear** is also undoable.
5. **GPX export**: export one drawing from its card, or export all non-empty drawing layers into a single `.gpx` with tracks. Desktop builds use the native save dialog.
6. **Autosave and legacy drafts**: drawing layers, colors, visibility, and camera position are saved in local application storage. Drawings saved by the older `Route Workshop` name are read automatically. Imported reference files live only for the current session and must be re-imported after restarting.
7. **Samples**: click **Load sample layers** (加载示例图层) — it uses synthetic built-in tracks, not personal data — or open `http://127.0.0.1:8765/?demo=1` in browser mode.

### Building for Different Platforms

See **[docs/BUILDING.md](docs/BUILDING.md)** for prerequisites, detailed commands, cross-compilation notes, code signing, and troubleshooting. Quick entry points:

| Target | Command (run on the target OS or specified build environment) | Main output |
| --- | --- | --- |
| macOS native `.app` + `.dmg` | `npm run build:mac` | `src-tauri/target/release/bundle/` |
| macOS Universal 2 (arm64 + x86_64) | `npm run build:mac:universal` (add both Rust targets first) | `src-tauri/target/universal-apple-darwin/release/bundle/` |
| Windows NSIS `.exe` + MSI `.msi` | `npm run build:win` | `src-tauri/target/release/bundle/` |
| Linux `.deb` / `.rpm` / `.AppImage` | `npm run build:linux` | `src-tauri/target/release/bundle/` |

Before desktop packaging, install Node.js 22 LTS, stable Rust, and the platform-specific system dependencies, then run `npm ci`. Tauri automatically copies the frontend into `dist/` before building.

For Windows migration by an agent, hand over **[docs/WINDOWS_MIGRATION.md](docs/WINDOWS_MIGRATION.md)**. It covers VBSCRIPT/MSI prerequisites, installed-app verification, and troubleshooting.

### Running and Testing Without Packaging

#### Local browser preview

- macOS: double-click `start.command` or run `./start.sh`.
- Linux: `./start.sh`.
- Windows:
  ```powershell
  py -m http.server 8765 --bind 127.0.0.1
  ```

Open `http://127.0.0.1:8765`. The browser version uses standard file downloads and requires no Rust installation.

#### Desktop development mode

Requires Node.js 22 LTS, stable Rust, and platform build tools (Xcode Command Line Tools on macOS):

```bash
npm ci
npm run tauri dev
```

#### Automated tests

```bash
npx playwright install chromium
npm test
```

Tests cover GPX/FIT parsing, distance and GPX round-trips, drawing/editing/undo, layer visibility and colors, basemap switching, language switching, and the desktop native-save bridge.

### Project Layout

- The frontend is build-free HTML/CSS/ES Modules. Leaflet lives in `vendor/`; the FIT decoder (`js/fit.js`) is an independent MIT-licensed implementation and does not bundle a proprietary SDK.
- `js/i18n.js` contains the Chinese/English dictionaries and language state.
- The Tauri 2 project lives in `src-tauri/`. `src-tauri/src/lib.rs` provides the native `save_gpx` command; browser environments fall back to Blob downloads.
- `app.withGlobalTauri: true` exposes the Tauri invoke bridge; `dragDropEnabled: false` leaves HTML5 file drops to the frontend.
- The vector icon source is `assets/icon.svg`; desktop icons are in `src-tauri/icons/`.
- `scripts/prepare-frontend.mjs` copies static frontend files into `dist/` for desktop builds.

---

## 许可证与第三方组件 / License

本项目原创代码基于 [MIT License](LICENSE) 开源（Copyright (c) 2026 TrailWeave contributors）。

- 内置 Leaflet 1.9.4 遵循 BSD 2-Clause License，详见 `vendor/leaflet/LICENSE`。
- 地图瓦片来自 Esri 和 OpenStreetMap 在线服务，瓦片内容遵循各自的服务条款与版权，不包含在 MIT 许可内。
- 完整第三方说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。本仓库未包含 Garmin FIT SDK 源码。

## License

Original TrailWeave code is licensed under the [MIT License](LICENSE). Bundled Leaflet is under the BSD 2-Clause License (`vendor/leaflet/LICENSE`). Online map tiles from Esri and OpenStreetMap are subject to their respective terms and are not covered by MIT. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for details.
