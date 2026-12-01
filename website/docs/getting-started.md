---
title: 安装与构建指南
description: KeepPace Windows 便携版运行、本地开发测试、单文件打包与 Android 构建步骤
---

# 安装与构建指南

## 便携绿色运行（Windows）

Windows 10/11 x64 双击 `KeepPace.exe` 即可运行（依赖系统内置 Microsoft Edge WebView2 Runtime）。

- 首次运行自动在 EXE 同目录建立 `.private/app/health.sqlite` 与 `.private/webview/`。
- 迁移个人数据前请先关闭应用，复制 `KeepPace.exe`、`.private/` 与 `data/`。
- 分发给他人时只需单个 `KeepPace.exe`。

## 前置开发环境

- Node.js 24+
- Rust stable（MSVC x64 / macOS / Linux 工具链）
- 同级目录检出共享套件仓库 [keep-suite-kit](https://github.com/gameknife/keep-suite-kit)：

```bash
git clone https://github.com/gameknife/keep-suite-kit.git ../keep-suite-kit
cd ../keep-suite-kit && npm install && npm run build
```

## 本地开发与测试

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

## 构建 Windows 单文件便携版

```powershell
# 可选：将 Google Desktop OAuth 客户端配置内置进 EXE
.\scripts\build-app.ps1 -GoogleOAuthClientPath '.private\ghealth\client_secret.json'

# 仅在本机已有 .private/ghealth 配置的目录运行时可省略参数
.\scripts\build-app.ps1
```

产物输出为根目录的 `KeepPace.exe`（已开启 `custom-protocol` 内嵌前端资源）。CI 发布可通过 `PERSONAL_HEALTH_GOOGLE_OAUTH_CLIENT_JSON` secret 注入客户端配置。

## Android 构建

前置要求：JDK 17、Android SDK / NDK、`adb` 与 Rust target `aarch64-linux-android`。

```bash
npx tauri android init
python ../keep-suite-kit/scripts/sync-app-icons.py
npx tauri android build
```
