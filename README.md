# 知律 KeepPace

**守心律，循节律。**

一本关于自己身体的手记。步数、睡眠、心率、跑过的路线，加上随手写的一句话。知律把手环里零散的数字收进一个安静的桌面应用，让你看见一整年的节奏，而不只是今天的步数。

[官网](https://gameknife.github.io/KeepPace/) · [下载](https://github.com/gameknife/KeepPace/releases/latest) · [更新日志](CHANGELOG.md) · [我的故事](https://gameknife.github.io/KeepPace/story)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="website/public/screenshots/today-dark.webp">
  <img src="website/public/screenshots/today-light.webp" alt="知律的今天页面">
</picture>

<sub>截图均为演示数据。</sub>

## 能做什么

- **一年一张图**：步数、距离、消耗与睡眠铺成年度热力图，哪几周偷懒一目了然。
- **把跑过的路再走一遍**：在地图上回放每条路线，拖动时间轴看当时的配速、心率与海拔。
- **昨晚恢复得怎么样**：睡眠分期、皮肤温差、呼吸频率、血氧与 HRV，都和你自己的常态比。
- **没有数据就说没有**：漏戴手环的日子用虚线连接，不算成零，也不拉低平均。
- **记一笔**：点一个标签、写一句话，回头就知道那几天为什么状态好。
- **手记海报**：路线、阶段与年度三种纸本海报，路线海报只画轨迹，不带地图底图。

## 下载

| 系统 | 文件 |
| :--- | :--- |
| Windows 10 / 11（x64） | [KeepPace-windows-x64.exe](https://github.com/gameknife/KeepPace/releases/latest/download/KeepPace-windows-x64.exe)，单文件，双击打开 |
| macOS 11+（Apple 芯片与 Intel） | [KeepPace-macos-universal.dmg](https://github.com/gameknife/KeepPace/releases/latest/download/KeepPace-macos-universal.dmg)，拖进「应用程序」 |

macOS 版还没有经过 Apple 公证，第一次打开请在「访达」里右键点按，再选「打开」。之后有新版本时，应用会校验签名并原地更新。详见 [安装与更新](https://gameknife.github.io/KeepPace/docs/getting-started)。

## 隐私

- 健康记录写在程序旁边的 `.private/` 与 `data/`，没有账号，也没有服务器
- 向 Google 申请的权限全部只读，授权只留在这台设备上
- 地图只提供底图，轨迹在本机绘制，不会上传
- 多设备同步是可选的，数据先在本机加密，再放进你自己的腾讯云 COS

技术细节见 [同步与隐私](https://gameknife.github.io/KeepPace/docs/sync-and-privacy)。

## 从源码构建

需要 Node.js 22、Rust stable，以及放在同一级目录的 [keep-suite-kit](https://github.com/gameknife/keep-suite-kit)。

```bash
git clone https://github.com/gameknife/keep-suite-kit.git
git clone https://github.com/gameknife/KeepPace.git
cd keep-suite-kit && npm install && npm run build
cd ../KeepPace && npm install
npx tauri dev
```

检查与打包：

```bash
npm run build
npm test
npm run test:rust
./scripts/build-app.sh          # Windows 用 .\scripts\build-app.ps1
```

### 手机界面

Android 版需要自己构建，没有提供安装包。准备好 JDK 17、Android SDK / NDK 与 Rust 目标 `aarch64-linux-android`：

```bash
npx tauri android init
python ../keep-suite-kit/scripts/sync-app-icons.py
npx tauri android build
```

<p align="center">
  <img src="website/public/screenshots/mobile-light.webp" alt="知律的手机界面" width="300">
</p>

### 目录结构

```text
src/                前端：React 19、TypeScript、Vite
src-tauri/          本机部分：Rust、Tauri 2、SQLite
legacy/             早期的本地网页版，仅供参考
scripts/            打包与检查脚本
docs/               开发文档
website/            官网内容
CHANGELOG.md        更新日志，也是发布说明的来源
```

使用自己的 Google 客户端配置，见 [连接 Google 健康](https://gameknife.github.io/KeepPace/docs/google-health-setup)。第三方组件的许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

### 规格

| 项目 | 说明 |
| :--- | :--- |
| 本地存储 | `.private/app/health.sqlite`（SQLite） |
| 应用标识 | `com.gameknife.keeppace` |
| 同步通道 | `keeppace-sync/{workspace_id}`，分享码 `kpcsync1_`，快照 `.kpcsnap` |
| 默认色板 | `sage` |

### 发布

1. 同步 `package.json`、`src-tauri/Cargo.toml` 与 `src-tauri/tauri.conf.json` 的版本号，在 `CHANGELOG.md` 顶部写好这一版。
2. 推送同名标签，例如 `v1.2.3`。GitHub Actions 会构建、签名并发布，说明取自更新日志。

官网在推送到 `main` 后自动更新。

## 知系 Keep Suite

四个应用各管一件事，共用同一套界面、更新机制和加密同步，都建立在 [keep-suite-kit](https://github.com/gameknife/keep-suite-kit) 上。

| 应用 | 管什么 | 去哪看 |
| :--- | :--- | :--- |
| **知脉 KeepFlow** | 本地代码、三家 AI 会话与 GitHub 协作 | [官网](https://gameknife.github.io/KeepFlow/) · [源码](https://github.com/gameknife/KeepFlow) |
| **知衡 KeepWise** | 净资产、投资收益、收支与财务自由度 | [官网](https://gameknife.github.io/KeepWise/) · [源码](https://github.com/gameknife/KeepWise) |
| **知律 KeepPace** | 手环里的步数、睡眠与路线 | [官网](https://gameknife.github.io/KeepPace/) · [源码](https://github.com/gameknife/KeepPace) |
| **知序 KeepDesk** | 待办、材料、常用网站与行情 | [官网](https://gameknife.github.io/KeepDesk/) · [源码](https://github.com/gameknife/KeepDesk) |
