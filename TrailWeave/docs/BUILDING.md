# 织径 TrailWeave 多平台编译指南 / Multi-Platform Build Guide

[中文](#zh) · [English](#en)

<a id="zh"></a>

## 中文版

### 1. 支持范围与基本原则

| 目标平台 | 推荐构建方式 | 主要产物 | 架构说明 |
| --- | --- | --- | --- |
| macOS Apple Silicon | 在 M 系列 Mac 上原生构建 | `.app`、`.dmg` | `aarch64-apple-darwin` |
| macOS Intel | 在 Intel Mac 上构建，或使用交叉目标 | `.app`、`.dmg` | `x86_64-apple-darwin` |
| macOS 通用版 | 在任一架构 Mac 上构建 Universal 2 | `.app`、`.dmg` | 同时包含 `arm64` 和 `x86_64` |
| Windows x64 | 在 x64 Windows 上原生构建 | NSIS `.exe`、WiX `.msi` | `x86_64-pc-windows-msvc` |
| Windows ARM64 | 在 ARM64 Windows 上原生构建 | NSIS `.exe`、WiX `.msi` | `aarch64-pc-windows-msvc` |
| Linux x64 / ARM64 | 在对应架构的 Linux 上原生构建 | `.deb`、`.rpm`、`.AppImage` | 取决于 Rust host target |
| 浏览器静态版 | 任意系统 | 静态文件目录 `dist/` | 架构无关 |

桌面安装包强烈建议在**目标操作系统和对应 CPU 架构**上构建：

- Windows 依赖 MSVC 与 WebView2，不从 macOS/Linux 交叉生成 Windows 安装包；使用 Windows 实机、虚拟机或 Windows CI runner。
- Linux 二进制依赖 WebKitGTK 和构建机的 glibc 版本；交叉架构还需要目标架构的 GTK/WebKit 系统库。跨架构分发建议用对应架构机器或 CI 分别构建。
- macOS 是例外：通过 Xcode 工具链和 `universal-apple-darwin` 目标，可以在一台 Mac 上方便地产出同时支持 Apple Silicon 和 Intel 的应用。

所有桌面产物版本号以 `src-tauri/tauri.conf.json` 的 `version` 为准，当前是 `1.0.0`。修改版本号时请同步检查 `package.json`、`src-tauri/Cargo.toml` 和文档中的示例文件名。

### 2. 所有桌面平台共用的准备步骤

需要：

- **Node.js 22 LTS**（推荐）和 npm。
- **Rust stable**（通过 rustup 安装）。
- 对应平台的本机系统依赖，见下文各节。

在仓库根目录执行：

```bash
npm ci
```

如果不需要桌面打包，只想跑浏览器自动化测试：

- macOS / Linux：
  ```bash
  npx playwright install chromium
  npm test
  ```
- Ubuntu / Debian 可让 Playwright 一并安装浏览器系统依赖：
  ```bash
  npx playwright install --with-deps chromium
  npm test
  ```
- Windows PowerShell 若禁止执行 `.ps1` 脚本，把 `npm` / `npx` 换成 `npm.cmd` / `npx.cmd`：
  ```powershell
  npx.cmd playwright install chromium
  npm.cmd test
  ```

预期测试结果为 `16/16 tests passed`（若后续增加测试，则以全部通过为准）。

Tauri 构建前会自动执行 `beforeBuildCommand: npm run prepare:frontend`，生成 `dist/`。也可手动执行：

```bash
npm run prepare:frontend
```

### 3. macOS 编译

#### 3.1 系统依赖

1. 安装 Xcode Command Line Tools：
   ```bash
   xcode-select --install
   ```
2. 安装 rustup 和 Rust stable：
   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
   ```
   安装后重开终端，或执行 `source "$HOME/.cargo/env"`。

项目已在 `src-tauri/tauri.conf.json` 中配置：

- 最低系统版本：`12.0`
- `signingIdentity: "-"`：使用 ad-hoc 签名，适合本机使用或未配置 Apple 证书的构建
- `hardenedRuntime: false`

#### 3.2 Apple Silicon 原生包（arm64）

在 M 系列 Mac 上：

```bash
npm run build:mac
```

本机构建脚本等价于 `tauri build --bundles app,dmg`，产物位于：

- `src-tauri/target/release/bundle/macos/TrailWeave.app`
- `src-tauri/target/release/bundle/dmg/TrailWeave_1.0.0_aarch64.dmg`

#### 3.3 Intel 包（x86_64）

在 Intel Mac 上直接运行 `npm run build:mac` 即可。若在 Apple Silicon Mac 上构建 Intel 目标：

```bash
rustup target add x86_64-apple-darwin
npm run tauri -- build --target x86_64-apple-darwin --bundles app,dmg
```

使用 `--target` 后，产物通常在：

```text
src-tauri/target/x86_64-apple-darwin/release/bundle/
```

可用下面命令准确查找：

```bash
find src-tauri/target -path '*/bundle/*' \( -name '*.app' -o -name '*.dmg' \)
```

#### 3.4 Universal 2 通用包（同时支持 M 系列和 Intel）

```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm run build:mac:universal
```

产物通常在 `src-tauri/target/universal-apple-darwin/release/bundle/`。用 `lipo -archs` 检查应用主程序确实包含两种架构：

```bash
lipo -archs src-tauri/target/universal-apple-darwin/release/bundle/macos/TrailWeave.app/Contents/MacOS/trailweave
```

应输出 `x86_64 arm64`（顺序可能不同）。

#### 3.5 签名、公证与分发

当前 ad-hoc 签名版本适合本机构建或直接发给本机使用。分发给其他 Mac 用户且希望避免 Gatekeeper 警告时，需要：

1. Apple Developer Program 的 **Developer ID Application** 证书（已导入钥匙串）。
2. 将 `signingIdentity` 改为证书名称，开启 `hardenedRuntime: true`，或通过单独 JSON 配置覆盖，例如 `src-tauri/tauri.release.conf.json`：
   ```json
   {
     "bundle": {
       "macOS": {
         "signingIdentity": "Developer ID Application: Your Name (TEAMID)",
         "hardenedRuntime": true
       }
     }
   }
   ```
3. 构建并公证：
   ```bash
   export APPLE_ID="you@example.com"
   export APPLE_PASSWORD="apple-app-specific-password"
   export APPLE_TEAM_ID="YOURTEAMID"
   npm run tauri -- build --config src-tauri/tauri.release.conf.json --bundles app,dmg
   ```
   不要把含真实密码的配置文件提交到版本库。也可使用 Tauri 支持的 App Store Connect API Key 环境变量。

本机校验命令：

```bash
codesign --verify --deep --strict --verbose=2 src-tauri/target/release/bundle/macos/TrailWeave.app
hdiutil verify src-tauri/target/release/bundle/dmg/*.dmg
```

### 4. Windows 编译

#### 4.1 系统依赖

1. **Visual Studio 2022 Build Tools**（或完整 Visual Studio）：安装“使用 C++ 的桌面开发”工作负载，确保包含 MSVC v143 和 Windows 10/11 SDK。
2. **Microsoft Edge WebView2 Runtime**：Windows 11 通常自带；缺失时安装 Evergreen Runtime。
3. **Rust MSVC 工具链**：
   ```powershell
   rustup toolchain install stable-x86_64-pc-windows-msvc
   rustup default stable-x86_64-pc-windows-msvc
   ```
   ARM64 Windows 使用 `stable-aarch64-pc-windows-msvc`。
4. **VBSCRIPT 可选功能（仅 MSI 打包需要）**：Windows 通常默认启用，但新版 Windows 或精简系统可能关闭。若构建出现 `light.exe` 或 VBSCRIPT 相关错误，前往：
   - 设置 → 应用 → 可选功能 → 更多 Windows 功能 → 勾选 `VBSCRIPT` → 确定（按提示重启）。
5. 确认 `cargo`、`rustc`、`node`、`npm` 在新打开的 PowerShell 中可用。

可选 winget 安装命令：

```powershell
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Rustlang.Rustup -e
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
winget install --id Microsoft.EdgeWebView2Runtime -e
```

#### 4.2 构建与测试

在原生架构 Windows 上：

```powershell
npm.cmd ci
npx.cmd playwright install chromium
npm.cmd test
npm.cmd run build:win
```

`build:win` 执行 `tauri build`，根据 `bundle.targets: "all"` 生成 Windows 支持的分发包，通常是 NSIS `.exe` 和 MSI `.msi`。

常见产物路径（版本号和架构以实际为准）：

```text
src-tauri/target/release/bundle/nsis/TrailWeave_1.0.0_x64-setup.exe
src-tauri/target/release/bundle/msi/TrailWeave_1.0.0_x64_en-US.msi
```

ARM64 原生构建时文件名通常包含 `arm64`。准确查找命令：

```powershell
Get-ChildItem src-tauri\target -Recurse -Include *.exe,*.msi | Where-Object { $_.FullName -match '\\bundle\\' }
```

建议项目路径短且不在 OneDrive 同步目录中，例如 `C:\work\trailweave`，避免 Rust 或 NSIS 长路径错误。

#### 4.3 签名与安装验证

未签名的 NSIS/MSI 在首次运行时可能出现 SmartScreen 提示。正式分发时使用有效代码签名证书，并按 [Tauri Windows 签名文档](https://v2.tauri.app/distribute/sign/windows/) 配置证书或签名服务。

安装后至少实测：

- GPX/FIT 文件选择导入和资源管理器拖放导入。
- 原生“另存为”导出到含中文和空格的路径，并重新导入验证内容。
- 导出时取消保存不报错。
- `中文 / EN` 切换后关闭重启仍记忆。
- `Ctrl+Z` 撤销和地图缩放正常。

Windows agent 的详细逐步迁移手册见 [WINDOWS_MIGRATION.md](WINDOWS_MIGRATION.md)。

### 5. Linux 编译

#### 5.1 发行版依赖

Tauri 2 在 Linux 使用 WebKitGTK 4.1，需要安装编译工具、WebKitGTK 4.1、OpenSSL、libsoup/GTK 相关开发包（由 WebKitGTK 包拉取）和 AppImage 工具链。

**Ubuntu 24.04 / Debian 12+（Tauri 官方 Debian 系依赖）：**

```bash
sudo apt update
sudo apt install -y \
  libwebkit2gtk-4.1-dev \
  build-essential \
  curl \
  wget \
  file \
  libxdo-dev \
  libssl-dev \
  libayatana-appindicator3-dev \
  librsvg2-dev \
  patchelf
```

**Fedora：**

```bash
sudo dnf install -y \
  gcc gcc-c++ make \
  webkit2gtk4.1-devel \
  openssl-devel \
  curl wget file \
  libxdo-devel \
  libappindicator-gtk3-devel \
  librsvg2-devel \
  patchelf
```

**Arch Linux：**

```bash
sudo pacman -S --needed \
  base-devel webkit2gtk-4.1 curl wget file openssl \
  libxdo libayatana-appindicator librsvg patchelf
```

不同发行版的包名可能略有变化。若提示找不到包，先确认发行版版本是否提供 `webkit2gtk-4.1`（不是旧的 `webkit2gtk-4.0`），或查阅 [Tauri 官方 Prerequisites](https://v2.tauri.app/start/prerequisites/)。

其他依赖：

- Node.js 22 LTS 与 npm（发行版仓库版本过旧时建议用 NodeSource 或 nvm 安装）。
- Rust stable（推荐 rustup）。
- AppImage 运行时常需要 FUSE 2：Ubuntu 24.04 可安装 `libfuse2t64`，旧 Ubuntu 安装 `libfuse2`；无 FUSE 的环境可用 `--appimage-extract` 运行解包后的应用。

#### 5.2 构建与产物

```bash
npm ci
npm run build:linux
```

`build:linux` 执行 `tauri build`，在支持的发行版上生成 `.deb`、`.rpm` 和 `.AppImage`。查找产物：

```bash
find src-tauri/target -path '*/bundle/*' \( -name '*.deb' -o -name '*.rpm' -o -name '*.AppImage' \) -type f
```

典型目录：

- Debian/Ubuntu 包：`src-tauri/target/release/bundle/deb/`
- RPM 包：`src-tauri/target/release/bundle/rpm/`
- AppImage：`src-tauri/target/release/bundle/appimage/`

安装示例（以实际文件名为准）：

```bash
sudo apt install ./src-tauri/target/release/bundle/deb/TrailWeave_*.deb
# 或 Fedora / openSUSE 系：
sudo dnf install ./src-tauri/target/release/bundle/rpm/TrailWeave-*.rpm
# AppImage 免安装：
chmod +x src-tauri/target/release/bundle/appimage/TrailWeave_*.AppImage
./src-tauri/target/release/bundle/appimage/TrailWeave_*.AppImage
```

注意：只在特定发行版打包时，RPM 或 DEB 是否适合其他发行版还取决于系统 WebKitGTK、OpenSSL、glibc 等依赖版本。希望用户解压即用或跨发行版尝试时，优先提供 AppImage，并说明其仍受 glibc 版本限制。

#### 5.3 提高 Linux 兼容性

`.deb`、`.rpm` 和 AppImage 都可能携带对构建机 glibc 的最低版本要求。要让旧系统也能运行，请在**目标用户群仍使用的较老受支持发行版**（如 Ubuntu 22.04 容器/构建机，前提是其可安装所需 WebKitGTK 4.1 依赖）或兼容的 CI 环境中构建，并在该环境上运行 `npm test` 和安装后冒烟测试。不要假设在高版本系统构建的二进制一定能在低版本 glibc 上运行。

### 6. 无桌面安装包的浏览器静态版

不需要 Node、Rust 或 Tauri，只要有一个静态 HTTP 服务器。ES Modules 不能可靠地通过双击 `file://` 方式运行，因此请使用 HTTP 服务。

在项目根目录：

- macOS：双击 `start.command`，或运行 `./start.sh`。
- macOS / Linux：
  ```bash
  ./start.sh
  ```
- Windows：
  ```powershell
  py -m http.server 8765 --bind 127.0.0.1
  # 若没有 py 启动器：
  python -m http.server 8765 --bind 127.0.0.1
  ```

访问 `http://127.0.0.1:8765`。浏览器版功能完整，导出使用浏览器下载而非系统原生保存命令。它不需要构建 `dist/`，直接从项目根目录提供文件即可。

### 7. 通用故障排查

- **地图界面空白 / 报错找不到模块**：先执行 `npm run prepare:frontend`，确认 `dist/index.html`、`dist/js/`、`dist/vendor/` 都存在。不要只复制 `index.html`。
- **地图有界面但瓦片不显示**：瓦片来自 Esri 和 OpenStreetMap，检查网络、代理和防火墙；CSP 只允许这两个来源及本应用资源。
- **导出没有触发浏览器下载**：检查是否是桌面版导出；桌面版会调用 `save_gpx`，若系统保存窗口取消则不会生成文件，属于正常行为。
- **桌面导出提示 invoke 失败**：确认 `tauri.conf.json` 的 `app.withGlobalTauri` 为 `true`，且前端参数为 `defaultName`、`content`。
- **Windows 找不到 `link.exe`**：确认使用 MSVC Rust toolchain，并在安装 C++ 工作负载的开发者环境中构建。
- **Windows MSI 报 `light.exe` / VBSCRIPT 错误**：启用 Windows 的 `VBSCRIPT` 可选功能后重试。
- **macOS 提示签名无效**：项目配置应保留 `signingIdentity: "-"`，使 Tauri 对完整 `.app` 做签名；不要只依赖链接器默认签名。运行 `codesign --verify --deep --strict` 检查。
- **DMG 临时卷卸载失败（Resource busy）**：检查 `hdiutil info` 中残留的构建镜像，确认没有窗口访问该临时卷后用 `hdiutil detach <设备> -force` 卸载对应临时卷，再重新打包。
- **Linux 提示缺少 WebKitGTK 4.1**：不要改成 `libwebkit2gtk-4.0-dev`；Tauri 2 需要的是 4.1 开发包。

<a id="en"></a>

## English Version

### 1. Supported Targets and Core Rules

| Target | Recommended build host | Main artifacts | Architecture / Rust target |
| --- | --- | --- | --- |
| macOS Apple Silicon | Native build on an Apple Silicon Mac | `.app`, `.dmg` | `aarch64-apple-darwin` |
| macOS Intel | Native Intel Mac or explicit cross target | `.app`, `.dmg` | `x86_64-apple-darwin` |
| macOS Universal | Build on any Mac with Universal 2 support | `.app`, `.dmg` | Both `arm64` and `x86_64` |
| Windows x64 | Native build on x64 Windows | NSIS `.exe`, WiX `.msi` | `x86_64-pc-windows-msvc` |
| Windows ARM64 | Native build on ARM64 Windows | NSIS `.exe`, WiX `.msi` | `aarch64-pc-windows-msvc` |
| Linux x64 / ARM64 | Native build on matching Linux architecture | `.deb`, `.rpm`, `.AppImage` | Depends on the Rust host target |
| Static browser build | Any OS | Static `dist/` directory | Architecture-independent |

Build desktop installers **natively on the target OS and CPU architecture** whenever possible:

- Windows requires MSVC and WebView2. Do not expect to cross-build Windows installers from macOS/Linux; use a Windows machine, VM, or Windows CI runner.
- Linux binaries link against WebKitGTK and the build host's glibc. Cross-architecture builds also need target-architecture GTK/WebKit system libraries and sysroots. Prefer separate native runners for x64 and ARM64.
- macOS supports cross-compilation through Xcode and can produce a Universal 2 binary on a single Mac.

The desktop bundle version comes from `src-tauri/tauri.conf.json` (`1.0.0` currently). When bumping it, also check `package.json`, `src-tauri/Cargo.toml`, and example filenames in documentation.

### 2. Common Preparation for All Desktop Platforms

Install **Node.js 22 LTS** with npm, **stable Rust via rustup**, and the OS-specific dependencies below. Then run from the repository root:

```bash
npm ci
```

To run only browser automation tests:

- macOS / Linux:
  ```bash
  npx playwright install chromium
  npm test
  ```
- Ubuntu / Debian, allowing Playwright to install system dependencies:
  ```bash
  npx playwright install --with-deps chromium
  npm test
  ```
- Windows PowerShell (use `.cmd` variants if script execution policy blocks `.ps1` shims):
  ```powershell
  npx.cmd playwright install chromium
  npm.cmd test
  ```

Expected result: `16/16 tests passed` (or all tests passing if tests have since been added).

Tauri automatically runs `beforeBuildCommand: npm run prepare:frontend` before a build to produce `dist/`. To prepare it manually:

```bash
npm run prepare:frontend
```

### 3. Building for macOS

#### 3.1 System Dependencies

Install Xcode Command Line Tools and stable Rust:

```bash
xcode-select --install
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
```

`src-tauri/tauri.conf.json` already configures macOS minimum system version `12.0`, `signingIdentity: "-"` (ad-hoc signing), and `hardenedRuntime: false`.

#### 3.2 Apple Silicon Native Build (arm64)

On an M-series Mac:

```bash
npm run build:mac
```

This runs `tauri build --bundles app,dmg` and produces:

- `src-tauri/target/release/bundle/macos/TrailWeave.app`
- `src-tauri/target/release/bundle/dmg/TrailWeave_1.0.0_aarch64.dmg`

#### 3.3 Intel Build (x86_64)

On an Intel Mac, run `npm run build:mac`. From an Apple Silicon Mac, you can request the Intel target explicitly:

```bash
rustup target add x86_64-apple-darwin
npm run tauri -- build --target x86_64-apple-darwin --bundles app,dmg
```

With `--target`, artifacts usually appear under `src-tauri/target/x86_64-apple-darwin/release/bundle/`. Locate them with:

```bash
find src-tauri/target -path '*/bundle/*' \( -name '*.app' -o -name '*.dmg' \)
```

#### 3.4 Universal 2 Build (Apple Silicon + Intel)

```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm run build:mac:universal
```

Artifacts are usually under `src-tauri/target/universal-apple-darwin/release/bundle/`. Verify the Mach-O architectures:

```bash
lipo -archs src-tauri/target/universal-apple-darwin/release/bundle/macos/TrailWeave.app/Contents/MacOS/trailweave
```

The output should list both `x86_64` and `arm64` (order may vary).

#### 3.5 Code Signing, Notarization, and Distribution

The repository uses ad-hoc signing by default, which is suitable for local builds. For public distribution outside the App Store without Gatekeeper warnings, obtain a **Developer ID Application** certificate and notarize the app.

Create an untracked override config such as `src-tauri/tauri.release.conf.json`:

```json
{
  "bundle": {
    "macOS": {
      "signingIdentity": "Developer ID Application: Your Name (TEAMID)",
      "hardenedRuntime": true
    }
  }
}
```

Then set App Store Connect credentials and build:

```bash
export APPLE_ID="you@example.com"
export APPLE_PASSWORD="apple-app-specific-password"
export APPLE_TEAM_ID="YOURTEAMID"
npm run tauri -- build --config src-tauri/tauri.release.conf.json --bundles app,dmg
```

Never commit real passwords or signing secrets to the repository. Tauri also supports App Store Connect API key environment variables.

Verify local bundles with:

```bash
codesign --verify --deep --strict --verbose=2 src-tauri/target/release/bundle/macos/TrailWeave.app
hdiutil verify src-tauri/target/release/bundle/dmg/*.dmg
```

### 4. Building for Windows

#### 4.1 System Dependencies

1. **Visual Studio 2022 Build Tools** (or Visual Studio) with the **Desktop development with C++** workload, including MSVC v143 and a Windows 10/11 SDK.
2. **Microsoft Edge WebView2 Runtime** (included on most Windows 11 installations).
3. **Rust MSVC toolchain**:
   ```powershell
   rustup toolchain install stable-x86_64-pc-windows-msvc
   rustup default stable-x86_64-pc-windows-msvc
   ```
   For native ARM64 Windows use `stable-aarch64-pc-windows-msvc`.
4. **VBSCRIPT optional feature (required for MSI packaging)**: usually enabled by default, but may be disabled on newer or stripped-down Windows installations. If MSI creation fails with `light.exe` or VBSCRIPT errors, enable it under **Settings → Apps → Optional features → More Windows features → VBSCRIPT**, click OK, and restart if prompted.
5. Open a fresh PowerShell window and confirm `cargo`, `rustc`, `node`, and `npm` are on `PATH`.

Optional `winget` setup:

```powershell
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Rustlang.Rustup -e
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
winget install --id Microsoft.EdgeWebView2Runtime -e
```

#### 4.2 Build and Test

On native-architecture Windows:

```powershell
npm.cmd ci
npx.cmd playwright install chromium
npm.cmd test
npm.cmd run build:win
```

`build:win` runs `tauri build` and uses `bundle.targets: "all"` to produce supported Windows bundles, normally both NSIS `.exe` and WiX `.msi`.

Typical output locations (version and architecture depend on the build):

```text
src-tauri/target/release/bundle/nsis/TrailWeave_1.0.0_x64-setup.exe
src-tauri/target/release/bundle/msi/TrailWeave_1.0.0_x64_en-US.msi
```

Native ARM64 builds normally contain `arm64` in the filename. Locate all bundles with:

```powershell
Get-ChildItem src-tauri\target -Recurse -Include *.exe,*.msi | Where-Object { $_.FullName -match '\\bundle\\' }
```

Keep the checkout path short and outside OneDrive synchronization folders (for example `C:\work\trailweave`) to avoid Rust and NSIS long-path issues.

#### 4.3 Signing and Installation Checks

Unsigned installers may trigger SmartScreen. For public distribution, sign the installers with a valid code-signing certificate using the options described in the [Tauri Windows signing guide](https://v2.tauri.app/distribute/sign/windows/).

After installing, test at least:

- Importing GPX/FIT via the file picker and by dragging files from File Explorer.
- Saving via the native save dialog to a path containing Chinese characters and spaces, then re-importing the result.
- Cancelling the save dialog without an error.
- Switching `中文 / EN`, restarting the app, and confirming persistence.
- `Ctrl+Z` undo and map zoom.

For a detailed agent runbook, see [WINDOWS_MIGRATION.md](WINDOWS_MIGRATION.md).

### 5. Building for Linux

#### 5.1 Distribution Dependencies

Tauri 2 uses WebKitGTK 4.1 on Linux.

**Ubuntu 24.04 / Debian 12+ (Tauri Debian prerequisites plus `patchelf`):**

```bash
sudo apt update
sudo apt install -y \
  libwebkit2gtk-4.1-dev \
  build-essential \
  curl \
  wget \
  file \
  libxdo-dev \
  libssl-dev \
  libayatana-appindicator3-dev \
  librsvg2-dev \
  patchelf
```

**Fedora:**

```bash
sudo dnf install -y \
  gcc gcc-c++ make \
  webkit2gtk4.1-devel \
  openssl-devel \
  curl wget file \
  libxdo-devel \
  libappindicator-gtk3-devel \
  librsvg2-devel \
  patchelf
```

**Arch Linux:**

```bash
sudo pacman -S --needed \
  base-devel webkit2gtk-4.1 curl wget file openssl \
  libxdo libayatana-appindicator librsvg patchelf
```

Package names vary slightly by release. Confirm that your distribution provides `webkit2gtk-4.1` (not just legacy `webkit2gtk-4.0`), and check the [Tauri prerequisites page](https://v2.tauri.app/start/prerequisites/) if a package cannot be found.

Additional requirements:

- Node.js 22 LTS and npm (use NodeSource or nvm if your distribution ships an older Node).
- Stable Rust via rustup.
- AppImage runtime execution often requires FUSE 2: install `libfuse2t64` on Ubuntu 24.04 or `libfuse2` on older Ubuntu releases. Without FUSE, an AppImage can be unpacked with `--appimage-extract`.

#### 5.2 Build and Outputs

```bash
npm ci
npm run build:linux
```

`build:linux` runs `tauri build`, producing supported `.deb`, `.rpm`, and `.AppImage` bundles. Locate them with:

```bash
find src-tauri/target -path '*/bundle/*' \( -name '*.deb' -o -name '*.rpm' -o -name '*.AppImage' \) -type f
```

Typical directories:

- Debian/Ubuntu: `src-tauri/target/release/bundle/deb/`
- RPM: `src-tauri/target/release/bundle/rpm/`
- AppImage: `src-tauri/target/release/bundle/appimage/`

Install or run examples (adjust filenames to the real output):

```bash
sudo apt install ./src-tauri/target/release/bundle/deb/TrailWeave_*.deb
# Fedora / openSUSE:
sudo dnf install ./src-tauri/target/release/bundle/rpm/TrailWeave-*.rpm
# Portable AppImage:
chmod +x src-tauri/target/release/bundle/appimage/TrailWeave_*.AppImage
./src-tauri/target/release/bundle/appimage/TrailWeave_*.AppImage
```

DEB/RPM compatibility on other distributions depends on their WebKitGTK, OpenSSL, glibc, and package naming. AppImage avoids package-manager integration, but still has a glibc baseline constraint.

#### 5.3 Improving Linux Compatibility

AppImages, RPMs, and DEBs built on a newer distribution may require that distribution's newer glibc on target machines. To support older systems, build in the oldest supported environment you intend to serve (for example an Ubuntu 22.04 build host/container if the required WebKitGTK 4.1 packages are available there) or a compatible CI environment. Run `npm test` and installed-app smoke tests in that environment. Do not assume binaries built on a newer OS will run on older glibc.

### 6. Static Browser Version (No Installer)

The browser version needs only a static HTTP server—no Node, Rust, or Tauri required. ES Modules should be served over HTTP rather than opened via `file://`.

From the project root:

- macOS: double-click `start.command`, or run `./start.sh`.
- macOS / Linux:
  ```bash
  ./start.sh
  ```
- Windows:
  ```powershell
  py -m http.server 8765 --bind 127.0.0.1
  # Or, without the py launcher:
  python -m http.server 8765 --bind 127.0.0.1
  ```

Open `http://127.0.0.1:8765`. The browser version has the same drawing and parsing features and uses normal browser downloads for GPX export. It serves files directly from the project root, so it does not require `dist/` to be built.

### 7. Common Troubleshooting

- **Blank map or module loading error**: run `npm run prepare:frontend` and confirm `dist/index.html`, `dist/js/`, and `dist/vendor/` exist. Do not copy only `index.html`.
- **UI loads but tiles do not**: tiles come from Esri and OpenStreetMap; check network, proxy, and firewall. CSP intentionally allows only these tile hosts plus app-local resources.
- **No browser download during desktop export**: desktop builds invoke the native `save_gpx` command. Cancelling the native save panel intentionally writes no file.
- **Desktop export invoke error**: ensure `app.withGlobalTauri` is `true` and the frontend invokes with `defaultName` and `content`.
- **Windows `link.exe` not found**: use the MSVC Rust toolchain and a Developer Command Prompt/PowerShell environment after installing the C++ workload.
- **Windows `light.exe` / VBSCRIPT MSI error**: enable the Windows `VBSCRIPT` optional feature and retry.
- **macOS signature invalid**: keep `signingIdentity: "-"` so Tauri signs the complete `.app` bundle rather than relying on the linker signature. Verify with `codesign --verify --deep --strict`.
- **DMG unmount failure (`Resource busy`)**: inspect `hdiutil info`, close processes accessing the temporary image, detach the matching temporary device with `hdiutil detach <device> -force`, and rerun packaging.
- **Linux WebKitGTK 4.1 missing**: do not substitute `libwebkit2gtk-4.0-dev`; Tauri 2 requires the 4.1 development package.
