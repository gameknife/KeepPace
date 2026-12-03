---
title: 安装、更新与构建指南
description: KeepPace 预编译版本下载、macOS 首次打开、内置签名自动更新、本地开发与 Android 构建步骤
---

# 安装、更新与构建指南

## 下载运行

前往 [GitHub Releases](https://github.com/gameknife/KeepPace/releases) 下载对应平台的预编译产物：

- **Windows 10/11 (x64)**：下载 `KeepPace-windows-x64.exe`，放入任意可写文件夹双击即用（免安装，依赖系统内置 Microsoft Edge WebView2 Runtime）。首次运行自动在同目录建立 `.private/app/health.sqlite` 与 `.private/webview/`。
- **macOS 11+ (Apple 芯片 & Intel)**：下载 `KeepPace-macos-universal.dmg`，将 `KeepPace.app` 拖入「应用程序」文件夹。

> **macOS 首次打开提示**：应用暂未经过 Apple 公证。请在「访达」中右键点按 `KeepPace.app` → 选择「打开」；如系统仍提示“已损坏”，请在终端执行 `xattr -cr /Applications/KeepPace.app`。

- 迁移个人数据前请先关闭应用，复制 `KeepPace.exe`、`.private/` 与 `data/`；分发给他人时只需单个可执行文件。

## 内置签名自动更新

KeepPace 桌面端内置基于 `keep-tauri-core` 的原位自动更新器：

- 启动时自动检查 GitHub Releases 的 `latest.json` 清单，发现新版本后通过 `UpdatePrompt` 提示升级；
- 下载后使用编译内置的知系发布公钥校验 `minisign` 签名，未通过校验绝不替换；
- **Windows / macOS** 均支持原子原位替换，升级全程保留本地健康库与 OAuth 授权。

## 从源码构建

### 前置开发环境

- Node.js 24+、Rust stable（MSVC x64 / macOS / Linux 工具链）
- 同级目录检出共享套件仓库 [keep-suite-kit](https://github.com/gameknife/keep-suite-kit)：

```bash
git clone https://github.com/gameknife/keep-suite-kit.git ../keep-suite-kit
cd ../keep-suite-kit && npm install && npm run build
```

### 本地开发与测试

```bash
npm install

# 前端构建检查
npm run build

# 领域算法单元测试（日期归属、热力图、配速、轨迹、历史同步等 45 项）
npm test

# Rust 单元测试（含 OAuth 回调与 health.sqlite 跨端合并）
npm run test:rust

# 启动桌面开发模式
npx tauri dev
```

### 构建 Windows 单文件便携版

```powershell
# 可选：将 Google Desktop OAuth 客户端配置内置进 EXE
.\scripts\build-app.ps1 -GoogleOAuthClientPath '.private\ghealth\client_secret.json'

# 仅在本机已有 .private/ghealth 配置的目录运行时可省略参数
.\scripts\build-app.ps1
```

产物输出为根目录的 `KeepPace.exe`（已开启 `custom-protocol` 内嵌前端资源）。CI 发布可通过 `PERSONAL_HEALTH_GOOGLE_OAUTH_CLIENT_JSON` secret 注入客户端配置。

### Android 构建

前置要求：JDK 17、Android SDK / NDK、`adb` 与 Rust target `aarch64-linux-android`。

```bash
npx tauri android init
python ../keep-suite-kit/scripts/sync-app-icons.py
npx tauri android build
```
