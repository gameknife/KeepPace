---
title: 安装与更新
description: 在 Windows 与 macOS 上安装知律 KeepPace，第一次打开怎么用，以及如何更新、换电脑和从源码构建。
---

# 安装与更新

## 下载

| 系统 | 文件 | 怎么用 |
| :--- | :--- | :--- |
| Windows 10 / 11（x64） | [KeepPace-windows-x64.exe](https://github.com/gameknife/KeepPace/releases/latest/download/KeepPace-windows-x64.exe) | 放进一个可写的文件夹，双击打开 |
| macOS 11+（Apple 芯片与 Intel） | [KeepPace-macos-universal.dmg](https://github.com/gameknife/KeepPace/releases/latest/download/KeepPace-macos-universal.dmg) | 打开后把应用拖进「应用程序」 |

Windows 版使用系统自带的 WebView2，不需要安装程序。旧版本和校验文件在 [GitHub Releases](https://github.com/gameknife/KeepPace/releases)。

::: tip macOS 第一次打开
应用还没有经过 Apple 公证。请在「访达」里右键点按 KeepPace，再选「打开」。如果仍提示「已损坏」，在终端执行：

```bash
xattr -cr /Applications/KeepPace.app
```
:::

## 第一次打开

1. 打开后点 **连接 Fitbit**，在浏览器里登录 Google 并授权。权限全部是只读的。如果 Google 提示应用未验证或账号没有权限，按 [连接 Google 健康](./google-health-setup) 换成你自己的客户端配置。
2. 同步完成后回到 **今天**，年度步履、昨晚的睡眠和近期锻炼都在这里。
3. 想记下当时的感觉，点侧栏的 **记一笔**，选个标签或写一句话。

## 更新

启动时会检查新版本，点「更新并重启」就会原地替换，数据不受影响。下载的文件会先校验签名，对不上就不会安装。每个版本改了什么，见 [更新日志](/changelog)。

## 数据放在哪

Windows 版的记录放在程序旁边的 `.private/` 与 `data/`，导出的海报在 `分享图片/`。换电脑时先退出应用，把这几个文件夹和 `KeepPace.exe` 一起拷过去。把应用分享给别人时，只发 `KeepPace.exe`，不要带上这些文件夹。

## 从源码构建

需要 Node.js 22、Rust stable，以及放在同一级目录的 [keep-suite-kit](https://github.com/gameknife/keep-suite-kit)。

```bash
git clone https://github.com/gameknife/keep-suite-kit.git
git clone https://github.com/gameknife/KeepPace.git
cd keep-suite-kit && npm install && npm run build
cd ../KeepPace && npm install
npx tauri dev
```

提交前运行：

```bash
npm run build
npm test  # 健康计算的单元测试
npm run test:rust  # Rust 测试
```

打包成单个程序，Windows 用 PowerShell，macOS 与 Linux 用 `./scripts/build-app.sh`：

```powershell
.\scripts\build-app.ps1 -GoogleOAuthClientPath '.private\ghealth\client_secret.json'
```

`-GoogleOAuthClientPath` 会把你自己的 Google 桌面客户端配置打进程序；不带这个参数也能构建，运行时再从 `.private/ghealth/client_secret.json` 读取。

### Android

手机界面目前需要自己构建，没有提供安装包。需要 JDK 17、Android SDK / NDK 与 Rust 目标 `aarch64-linux-android`。

```bash
npx tauri android init
python ../keep-suite-kit/scripts/sync-app-icons.py
npx tauri android build
```
