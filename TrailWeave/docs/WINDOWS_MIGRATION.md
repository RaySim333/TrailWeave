# Windows 迁移与打包执行手册（给 Agent） / Windows Migration & Packaging Runbook (for Agents)

[中文](#zh) · [English](#en) · [多平台编译指南 / Multi-Platform Build Guide](BUILDING.md)

<a id="zh"></a>

## 中文版

> **任务目标**：把现有“织径 TrailWeave” Tauri 2 工程在 Windows 上编译、测试并产出可安装的 `.exe`（NSIS）和 `.msi`（WiX）安装包，同时验证原生 GPX 保存、文件拖放和中英双语。
>
> 本文是按顺序执行的 runbook。除非遇到与本文假设不符的实际错误并记录原因，否则不要重写前端、不要换掉 Tauri、不要修改品牌名或删除测试。

### 1. 迁移前需要理解的工程约束

先阅读这些文件：

- `package.json`、`package-lock.json`
- `src-tauri/tauri.conf.json`
- `src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/src/lib.rs`、`src-tauri/build.rs`
- `src-tauri/capabilities/default.json`
- `scripts/prepare-frontend.mjs`
- `js/app.js`、`js/i18n.js`
- `tests/run-tests.mjs`、`tests/test.js`

关键约束：

1. 前端是零构建静态文件。`npm run prepare:frontend` 把 `index.html`、`styles.css`、`js/`、`vendor/`、`assets/` 复制到 `dist/`。不要只把 `dist/` 当源码修改；源码永远在项目根目录。
2. `tauri.conf.json` 中 `frontendDist` 是 `../dist`，`beforeBuildCommand` 自动准备 `dist/`。`build:win` 执行 `tauri build`，会触发这一步。
3. `app.withGlobalTauri` 必须为 `true`，因为前端通过 `window.__TAURI__.core.invoke` 调用原生命令。
4. `dragDropEnabled` 必须为 `false`，否则 Windows WebView2 的文件拖放会被 Tauri 拦截，HTML5 `drop` 事件收不到文件。
5. `save_gpx` 是同步 Rust command，负责弹系统保存窗口、补 `.gpx` 扩展名并写 UTF-8 文件。不要在 Windows 上把它改成 Blob `<a download>`，也不要改成异步后台线程弹模态框。
6. CSP 已允许 Esri 和 OpenStreetMap 图片加载，以及 Tauri IPC。若地图空白但应用外壳正常，先查 WebView2 DevTools 的 Console / Network 是否有 CSP 报错。
7. `src-tauri/icons/icon.ico` 已生成。除非更换 `assets/icon.svg`，否则不用重新生成图标。

### 2. 准备 Windows 环境

适用 Windows 10/11（推荐 Windows 11，x64 或 ARM64 原生构建）。以 PowerShell 执行；安装系统组件时允许管理员权限。

#### 2.1 必装组件

1. **Node.js 22 LTS**。
2. **Rust stable MSVC toolchain**：Windows 原生桌面构建不要用 `gnu` toolchain。
3. **Visual Studio 2022 Build Tools**：安装“使用 C++ 的桌面开发”工作负载，或至少 MSVC v143 编译器、Windows 10/11 SDK 和 C++ 构建工具。
4. **Microsoft Edge WebView2 Runtime**：Windows 11 通常已内置；缺失时安装 Evergreen Runtime。
5. **VBSCRIPT 可选功能（MSI 打包必需）**：Windows 通常默认启用，但新版或精简系统可能关闭。前往“设置 → 应用 → 可选功能 → 更多 Windows 功能”，确认勾选 `VBSCRIPT` 并点击确定（按提示重启）。不启用时可能报 `failed to run light.exe` 或 VBSCRIPT 相关错误。

可用 `winget` 安装前四项（若机器没有 `winget`，使用官方安装器）：

```powershell
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Rustlang.Rustup -e
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
winget install --id Microsoft.EdgeWebView2Runtime -e
```

安装后**关闭并重新打开 PowerShell**，刷新 `PATH`，再检查：

```powershell
node -v
npm -v
rustc --version
cargo --version
rustup show active-toolchain
```

要求：

- `node` 推荐为 22.x。
- active toolchain 应以 `pc-windows-msvc` 结尾，例如 `stable-x86_64-pc-windows-msvc`。若是 `gnu`，执行：

```powershell
rustup toolchain install stable-x86_64-pc-windows-msvc
rustup default stable-x86_64-pc-windows-msvc
```

ARM64 Windows 原生构建使用 `stable-aarch64-pc-windows-msvc`；安装包文件名中的架构会相应变为 `arm64`。建议在对应架构的 Windows 机器或虚拟机上做原生构建。

#### 2.2 目录与命令行注意

- 把仓库放到短路径，例如 `C:\work\trailweave`，避免 Windows 长路径导致 Rust/NSIS 构建失败；不要放在 OneDrive 同步目录内。
- 若 PowerShell 阻止执行 `npm.ps1`，不要全局放宽安全策略，改用 `npm.cmd` / `npx.cmd`，或在当前进程设置 `Set-ExecutionPolicy -Scope Process Bypass`。
- 确保磁盘至少有 5 GB 可用空间（Cargo `target/` 首次编译会占数 GB）。
- 首次构建 Rust crates、WiX/NSIS 工具需要联网。

### 3. 安装依赖并运行自动化测试

在项目根目录执行：

```powershell
npm.cmd ci
npx.cmd playwright install chromium
npm.cmd test
```

预期结果：输出 `16/16 tests passed`（如果后续增加了测试，则以全部通过且无失败为准）。

若 `npm ci` 报 lockfile 不同步，不要直接删 lockfile 掩盖问题；确认 `package.json` 完整且未被半途中断的写入破坏，再决定是否用 `npm.cmd install` 更新 lockfile，并在交付说明里写明原因。

### 4. 桌面开发模式真机冒烟测试

```powershell
npm.cmd run tauri dev
```

首次编译可能需要 5–15 分钟。窗口标题应包含 `织径 TrailWeave`，默认中文界面。逐项验证：

1. **双语**：点击 `EN`，按钮、工具提示、动态“当前手绘 / Active drawing”和图层卡片立即变为英文；点击 `中文` 切回。关闭并重启应用后，语言选择仍保留。
2. **示例**：点击“加载示例图层”，出现 2 个参考图层和 1 个非空手绘图层。
3. **原生另存为**：点击手绘卡片上的“导出 GPX”：
   - 弹出 **Windows 原生保存对话框**，不是浏览器下载栏，也不是静默写到未知目录。
   - 默认文件名为 `.gpx`。
   - 保存到包含中文和空格的路径，例如 `C:\Users\Public\Documents\织径 测试.gpx`。
   - 界面显示“已保存：…”。把刚保存的文件通过“导入 GPX / FIT”重新导入，能生成一个轨迹点数一致的参考图层。
4. **取消导出**：再导出一次并点击“取消”：不弹错误提示，不产生空文件。
5. **文件导入**：选择 `.gpx` 和 `.fit` 文件都能导入；损坏文件在状态区给出当前语言的错误提示。
6. **资源管理器拖放**：从 Windows 资源管理器把 `.gpx` 拖到地图上：出现拖放遮罩，松手后导入。这一步专门验证 `dragDropEnabled: false`。
7. **编辑功能**：绘制、`Ctrl+Z` 撤销、反转、清空、编辑模式插入/删除节点均正常。
8. **地图瓦片**：网络可用时卫星图、街道图和标注叠加能加载；离线时应用外壳、导入和导出仍可用。
9. **Tauri 桥接**：在开发窗口 DevTools Console 执行 `Boolean(window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke)`，结果必须为 `true`。

### 5. 构建 Windows 安装包

```powershell
npm.cmd run build:win
```

`build:win` 执行 `tauri build`；`bundle.targets` 为 `"all"`，Windows 下会构建平台支持的安装包格式（通常包括 NSIS `.exe` 和 WiX `.msi`）。也可显式只构建其中一种：

```powershell
npm.cmd run tauri -- build --bundles nsis
npm.cmd run tauri -- build --bundles msi
```

查找实际产物：

```powershell
Get-ChildItem src-tauri\target\release\bundle -Recurse -Include *.exe,*.msi | Select-Object FullName, Length
```

典型路径（版本号和架构以实际输出为准）：

- NSIS：`src-tauri/target/release/bundle/nsis/TrailWeave_1.0.0_x64-setup.exe`
- MSI：`src-tauri/target/release/bundle/msi/TrailWeave_1.0.0_x64_en-US.msi`

### 6. 安装后验收与交付

构建完成后，不要只验证 `tauri dev`：

1. 把最终 `.exe` 或 `.msi` 安装到当前用户环境，启动安装后的 **TrailWeave**。
2. 在安装后的应用中重复第 4 节的导入、原生另存为（含中文路径）、取消导出、拖放和语言重启记忆检查。
3. 检查开始菜单和卸载入口是否显示 **TrailWeave**。
4. 计算 SHA-256：

```powershell
Get-FileHash src-tauri\target\release\bundle\nsis\*.exe -Algorithm SHA256
Get-FileHash src-tauri\target\release\bundle\msi\*.msi -Algorithm SHA256
```

把最终 `.exe` / `.msi` 复制到独立交付目录（例如 `release/windows/`），同时保留校验值。

### 7. 代码签名与分发说明（非本次必须项）

未签名的安装包在 Windows 上可能触发 SmartScreen“未知发布者”提示，这不代表构建失败。测试时可点“更多信息 → 仍要运行”。

如果交付方提供代码签名证书，再按 [Tauri Windows 签名文档](https://v2.tauri.app/distribute/sign/windows/) 配置 Authenticode 签名（NSIS/MSI 均可签名）。不要把个人证书密码、PFX 文件或令牌写进仓库、`tauri.conf.json` 或日志。

### 8. 常见问题排查

- **链接失败，找不到 `link.exe` 或 Windows SDK**：确认安装的是 MSVC Build Tools 的 C++ 工作负载和 Windows SDK，不是只装了 Rust GNU。用 **x64 Native Tools Command Prompt for VS 2022**（或开发者 PowerShell）重新打开并执行 `npm.cmd run build:win`。
- **MSI 构建报 `light.exe` 或 VBSCRIPT 错误**：按第 2.1 节启用 Windows `VBSCRIPT` 可选功能，重启后重试。
- **Rust 编译报 `os error 206` 或路径过长**：把项目移到 `C:\tw` 这类短路径后重试；不要把 `target/` 放在 OneDrive 同步目录里。
- **应用窗口打开但白屏**：
  1. 用 `npm.cmd run tauri dev` 打开 DevTools，看 Console 与 Network。
  2. 确认 `dist/index.html` 存在，且资源引用是相对路径 `./vendor/...`、`./styles.css`、`./js/app.js`。
  3. 确认没有绕过 `prepare:frontend` 直接拿旧 `dist` 打包。
  4. 检查 `tauri.conf.json` 的 CSP 是否被人为加严。
- **点击导出没有文件、没有提示**：
  - 在 DevTools 查 `Boolean(window.__TAURI__?.core?.invoke)`，应为 `true`。
  - 查 Console 是否有 `save_gpx` command 未找到或参数错误。前端参数名必须是 `defaultName` 和 `content`（Tauri 会把 camelCase 映射到 Rust 的 `default_name`）。
  - 确认点击的是有手绘点图层上的“导出 GPX”，空图层按钮处于禁用状态。
- **地图能显示但瓦片全失败**：确认机器能访问 `server.arcgisonline.com` 和 `*.tile.openstreetmap.org`，并检查公司代理或防火墙。瓦片失败不影响本地 GPX/FIT 解析和路线绘制；不要为了绕过网络问题而删除 CSP 限制。

### 9. Agent 最终汇报格式

完成后请明确汇报：

- Windows 版本、CPU 架构、Node / Rust 版本。
- `npm test`（或 `npm.cmd test`）的实际结果。
- 产出的安装包绝对路径、文件大小和 SHA-256。
- 第 4 节验收项中实际执行通过的项目，以及未能验证的项目（如有）。
- 安装后的应用是否亲自启动并验证过导出和拖放。
- 对代码做过的任何修改及原因；未修改也明确写“未修改业务代码”。

---

<a id="en"></a>

## English Version

> **Objective**: compile and test the existing TrailWeave (织径) Tauri 2 project on Windows, produce installable `.exe` (NSIS) and `.msi` (WiX) packages, and verify native GPX saving, file drag-and-drop, and Chinese/English localization.
>
> Follow this runbook in order. Do not rewrite the frontend, replace Tauri, change the brand, or delete tests unless you encounter a concrete error that contradicts an assumption here and document why.

### 1. Engineering Constraints to Understand First

Read these files before changing anything:

- `package.json`, `package-lock.json`
- `src-tauri/tauri.conf.json`
- `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/src/lib.rs`, `src-tauri/build.rs`
- `src-tauri/capabilities/default.json`
- `scripts/prepare-frontend.mjs`
- `js/app.js`, `js/i18n.js`
- `tests/run-tests.mjs`, `tests/test.js`

Key constraints:

1. The frontend consists of zero-build static files. `npm run prepare:frontend` copies `index.html`, `styles.css`, `js/`, `vendor/`, and `assets/` into `dist/`. Always edit source files in the repository root, never only inside `dist/`.
2. `tauri.conf.json` uses `frontendDist: "../dist"` and a `beforeBuildCommand` that prepares `dist/`. `build:win` runs `tauri build`, so this preparation runs automatically.
3. `app.withGlobalTauri` must remain `true` because the frontend calls `window.__TAURI__.core.invoke`.
4. `dragDropEnabled` must remain `false`; otherwise Tauri intercepts OS file drops in WebView2 and the HTML5 `drop` handler receives no files.
5. `save_gpx` is a synchronous Rust command that opens the system save dialog, appends `.gpx` when needed, and writes UTF-8 content. Do not replace it with Blob `<a download>` or move its modal dialog to a background thread.
6. The CSP already permits Esri and OpenStreetMap tile images and Tauri IPC. If the shell renders but the map is blank, inspect WebView2 DevTools Console and Network for CSP errors.
7. `src-tauri/icons/icon.ico` is already generated. Regenerate icons only if `assets/icon.svg` changes.

### 2. Prepare the Windows Environment

Supported: Windows 10/11, recommended Windows 11, native x64 or ARM64 builds. Run commands in PowerShell and allow administrator elevation for system components.

#### 2.1 Required Components

1. **Node.js 22 LTS**.
2. **Rust stable MSVC toolchain** (do not use the `gnu` toolchain for native Windows desktop builds).
3. **Visual Studio 2022 Build Tools** with **Desktop development with C++** (or at least the MSVC v143 compiler, Windows 10/11 SDK, and C++ build tools).
4. **Microsoft Edge WebView2 Runtime** (preinstalled on most Windows 11 systems; install the Evergreen Runtime if missing).
5. **VBSCRIPT optional feature (required for MSI packaging)**: enabled by default on many systems, but sometimes disabled on newer or stripped-down Windows editions. Open **Settings → Apps → Optional features → More Windows features**, check `VBSCRIPT`, click OK, and restart if prompted. Without it, MSI bundling can fail with `failed to run light.exe` or VBSCRIPT errors.

Install the first four components with `winget` (or use official installers on systems without `winget`):

```powershell
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Rustlang.Rustup -e
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
winget install --id Microsoft.EdgeWebView2Runtime -e
```

After installing, **close and reopen PowerShell** to refresh `PATH`, then verify:

```powershell
node -v
npm -v
rustc --version
cargo --version
rustup show active-toolchain
```

Requirements:

- Node 22.x is recommended.
- The active toolchain must end in `pc-windows-msvc`, such as `stable-x86_64-pc-windows-msvc`. If it ends in `gnu`, run:

```powershell
rustup toolchain install stable-x86_64-pc-windows-msvc
rustup default stable-x86_64-pc-windows-msvc
```

For native builds on ARM64 Windows, use `stable-aarch64-pc-windows-msvc`; bundle filenames will include `arm64`. Prefer native builds on matching-architecture Windows hardware or VMs.

#### 2.2 Paths and Shell Notes

- Use a short checkout path such as `C:\work\trailweave`, outside OneDrive synchronization folders, to avoid Rust and NSIS long-path errors.
- If PowerShell blocks `npm.ps1`, do not relax machine-wide policy. Use `npm.cmd` and `npx.cmd`, or run `Set-ExecutionPolicy -Scope Process Bypass` for the current process only.
- Keep at least 5 GB of free disk space for the Cargo build tree and bundler tools.
- The first build needs internet access to fetch Rust crates and WiX/NSIS tools.

### 3. Install Dependencies and Run Automated Tests

From the repository root:

```powershell
npm.cmd ci
npx.cmd playwright install chromium
npm.cmd test
```

Expected result: `16/16 tests passed` (or all tests passing if more have been added).

If `npm ci` reports a lockfile mismatch, do not simply delete the lockfile. Verify that `package.json` is intact and was not partially written, decide deliberately whether to update the lockfile with `npm.cmd install`, and document the reason in your report.

### 4. Installed-Style Smoke Test in Desktop Development Mode

Run:

```powershell
npm.cmd run tauri dev
```

The first compilation may take 5–15 minutes. The window title should contain `织径 TrailWeave` and the default UI language is Chinese. Verify each item:

1. **Localization**: click `EN` and confirm buttons, tooltips, dynamic active-drawing labels, and layer cards switch immediately to English. Switch back with `中文`. Close and restart the app and confirm the selected language persists.
2. **Samples**: click “加载示例图层” and confirm two reference layers and one non-empty drawing layer appear.
3. **Native save dialog**: click **Export GPX / 导出 GPX** on a drawing card:
   - A **Windows native save dialog** opens (not a browser download shelf and not a silent write to an unknown folder).
   - The suggested filename ends in `.gpx`.
   - Save to a path containing Chinese characters and spaces, such as `C:\Users\Public\Documents\织径 测试.gpx`.
   - The UI shows a saved-path message. Re-import the saved file with the GPX/FIT importer and confirm it creates a reference layer with the same number of points.
4. **Cancel export**: export again and click Cancel. Confirm no error appears and no empty file is created.
5. **File picker import**: import both `.gpx` and `.fit` files. Confirm a corrupt file produces an error in the current UI language.
6. **Explorer drag-and-drop**: drag a `.gpx` file from Windows File Explorer onto the map. A drop overlay should appear and the file should import on release. This verifies `dragDropEnabled: false`.
7. **Editing**: verify drawing, `Ctrl+Z` undo, reverse direction, clear, and midpoint insert / vertex delete in edit mode.
8. **Map tiles**: with internet access, satellite imagery, streets, and overlays load. Offline, the shell, file import, and GPX export must still work.
9. **Tauri bridge**: in the development window's DevTools Console, evaluate `Boolean(window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke)` and confirm it returns `true`.

### 5. Build Windows Installers

```powershell
npm.cmd run build:win
```

`build:win` runs `tauri build`; with `bundle.targets` set to `"all"`, it produces supported Windows bundle formats (normally both NSIS `.exe` and WiX `.msi`). To build only one format:

```powershell
npm.cmd run tauri -- build --bundles nsis
npm.cmd run tauri -- build --bundles msi
```

Locate the actual outputs:

```powershell
Get-ChildItem src-tauri\target\release\bundle -Recurse -Include *.exe,*.msi | Select-Object FullName, Length
```

Typical paths (version and architecture depend on your build):

- NSIS: `src-tauri/target/release/bundle/nsis/TrailWeave_1.0.0_x64-setup.exe`
- MSI: `src-tauri/target/release/bundle/msi/TrailWeave_1.0.0_x64_en-US.msi`

### 6. Post-Install Verification and Packaging

Do not stop at testing `tauri dev`:

1. Install the final `.exe` or `.msi` into the user environment and launch the installed **TrailWeave** app.
2. Repeat the import, Chinese-path native save, cancelled save, drag-and-drop, and language-persistence checks from Section 4 inside the installed app.
3. Check that Start Menu and uninstall entries display **TrailWeave**.
4. Compute SHA-256 checksums:

```powershell
Get-FileHash src-tauri\target\release\bundle\nsis\*.exe -Algorithm SHA256
Get-FileHash src-tauri\target\release\bundle\msi\*.msi -Algorithm SHA256
```

Copy the final `.exe` and `.msi` to a clean delivery directory (for example `release/windows/`) and retain the checksums.

### 7. Code Signing and Distribution (Optional for This Task)

Unsigned installers may trigger a Windows SmartScreen “unknown publisher” warning; this does not mean the build failed. For testing you can choose **More info → Run anyway**.

If the delivery owner supplies a code-signing certificate, configure Authenticode signing according to the [Tauri Windows signing documentation](https://v2.tauri.app/distribute/sign/windows/). Never put certificate passwords, PFX files, or signing tokens into the repository, `tauri.conf.json`, or logs.

### 8. Troubleshooting

- **Linker failure (`link.exe` or Windows SDK missing)**: confirm the MSVC C++ workload and Windows SDK are installed and the active Rust toolchain is MSVC rather than GNU. Re-run `npm.cmd run build:win` from an **x64 Native Tools Command Prompt for VS 2022** or Developer PowerShell.
- **MSI build fails on `light.exe` or VBSCRIPT**: enable the Windows `VBSCRIPT` optional feature as described in Section 2.1, restart, and retry.
- **Rust fails with `os error 206` or path-length errors**: move the checkout to a short path such as `C:\tw` and avoid OneDrive-synced build directories.
- **Window opens blank**:
  1. Run `npm.cmd run tauri dev` and inspect DevTools Console and Network.
  2. Confirm `dist/index.html` exists and uses relative paths such as `./vendor/...`, `./styles.css`, and `./js/app.js`.
  3. Ensure you did not package a stale `dist/` by bypassing `prepare:frontend`.
  4. Check that the CSP in `tauri.conf.json` was not tightened incorrectly.
- **Clicking Export produces no file and no status message**:
  - Check `Boolean(window.__TAURI__?.core?.invoke)` in DevTools; it must be `true`.
  - Check Console for an unknown `save_gpx` command or argument serialization errors. The frontend argument names must be `defaultName` and `content` (Tauri maps camelCase to Rust's `default_name`).
  - Confirm the clicked drawing layer actually has points; the export button on an empty drawing is disabled by design.
- **Map shell loads but all tiles fail**: confirm the machine can reach `server.arcgisonline.com` and `*.tile.openstreetmap.org` and check proxy/firewall rules. Tile failure does not prevent local GPX/FIT parsing or drawing; do not remove CSP restrictions to work around a network issue.

### 9. Required Final Report from the Agent

When finished, report clearly:

- Windows version, CPU architecture, and Node / Rust versions.
- Actual `npm test` (or `npm.cmd test`) result.
- Absolute paths, file sizes, and SHA-256 hashes of produced installers.
- Which Section 4 checks actually passed and which (if any) could not be verified.
- Whether you launched the installed app itself and tested export and drag-and-drop there.
- Any code changes you made and why (or state explicitly “No business code was modified”).
