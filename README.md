# 知律 · KeepPace

本地优先的个人健康手记原生应用，连接 Google Health / Fitbit Air，隶属于 **知系 · Keep Suite** 产品家族，共享 [keep-suite-kit](https://github.com/gameknife/keep-suite-kit) 视觉规范、品牌固化资产、无边框窗口壳层与端到端加密 COS 同步引擎。

## 界面预览（玉瓷浅色 · 森系苔绿）

### 桌面端

![知律 KeepPace 桌面端浅色界面](docs/screenshots/keeppace-desktop-light.png)

### Android 移动端

<p align="center">
  <img src="docs/screenshots/keeppace-mobile-light.png" alt="知律 KeepPace Android 移动端浅色界面" width="320" />
</p>

> 以上预览使用示例数据，支持在 **玉瓷浅色 / 曜石深色**（含暗色热力图、深色地图与双主题分享海报）与 4 套共享色板间自由切换。

## 产品规格

| 属性 | 说明 |
| :--- | :--- |
| **产品名** | 知律 · `KeepPace` |
| **Bundle ID** | `com.gameknife.keeppace` |
| **技术栈** | Tauri 2 + React 19 + TypeScript 5.8 + Vite 7 + Rust + SQLite |
| **默认主题** | 森系苔绿（`sage`），支持 玉瓷浅色 / 曜石深色 × 4 套共享色板切换 |
| **目标平台** | Windows / macOS / Linux 桌面原生 App + Android 移动端 |
| **核心存储** | `.private/app/health.sqlite`（SQLite，含指标、运动、睡眠、体重、手记与轨迹缓存） |
| **COS 同步通道** | `keeppace-sync/{workspace_id}` · 分享码前缀 `kpcsync1_` · 快照 `.kpcsnap` |

---

## 核心能力

- **今日简报与核心体征**：按时段与历史基线生成温暖简报，展示真实步数、主睡眠、静息心率、HRV 与近 6/7 日节律条，缺失值留空不伪造零值。
- **年度健康热力图**：支持步数、锻炼距离、活动消耗、活跃区间、睡眠多指标与滚动 52 周 / 自然年切换，全面适配玉瓷浅色与曜石深色主题。
- **运动与 GPS 轨迹**：按类型与是否含 GPS 筛选训练记录；按需读取并缓存 TCX 轨迹，在本地打包的 Leaflet + OpenStreetMap（支持深色调滤镜与纯轨迹模式）上回放路线、配速与心率。
- **睡眠与身体趋势**：主睡眠与小睡分离、深睡/核心/REM 分期可视化、近 7 日睡眠节律、体重实测与 BMI 追踪。
- **零阻力生活打卡与随手手记**：点击生活标签（咖啡、练爽了、轻食、晚睡等）与简短随记即时写库并触发多端同步。
- **森系手记海报**：阶段手记（`1080 × 1440`）、路线手记（`1080 × 1350`）与年度手记（`1600 × 1000`）三类封面式 PNG 海报，纸本浅色 / 林间夜读两种质感，内置思源宋体子集确保各端排版一致；桌面端自动保存至同目录 `分享图片/`（文件名前缀 `KeepPace-`）。
- **双端安静布局**：
  - **桌面端**：34px 留空悬浮标题栏 + 克制安静的 4 视图侧栏（`今天 / 运动与足迹 / 睡眠与恢复 / 身体与趋势`，无强行凑数的冗余按钮）。
  - **移动端（Android）**：共享 `MobileHeader` 顶栏 + `今天 / 运动 / 睡眠 / 趋势` 4 项安静底部栏，专注随时查看指标与随手打卡。

---

## 本地数据与安全隐私

- **便携绿色运行**：Windows 10/11 x64 双击 `KeepPace.exe` 即用（依赖系统内置 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)）。
- **本地目录结构**（桌面便携模式，位于 EXE 同目录；移动端使用应用私有目录）：
  - 健康数据库：`.private/app/health.sqlite`
  - COS 同步配置：`.private/sync/`
  - Google OAuth 凭据：`.private/ghealth/`（**严格本机留存，永不纳入 COS 同步**）
  - 原始快照归档：`data/`
  - WebView2 隔离缓存：`.private/webview/`
  - 导出海报：`分享图片/`
- **迁移与分发**：迁移个人记录请先关闭应用，复制 `KeepPace.exe`、`.private/` 与 `data/`；分发给他人仅需单个 `KeepPace.exe`。
- **地图隐私**：OpenStreetMap 底图仅按当前视口加载瓦片，原始 WGS84 GPS 路线在本机 Leaflet 叠加，不向地图服务上传轨迹，也不对大陆坐标额外套用 GCJ-02 偏移。

---

## 多端 COS 端到端加密同步

基于共享 crate `keep-sync-cos` 实现桌面端与移动端数据同步：

- **端到端加密**：使用 `Argon2id`（按 `keeppace-sync-key::{workspace_id}` 派生密钥）+ `XChaCha20-Poly1305` 加密快照 + `BLAKE3` 完整性校验。
- **独立通道隔离**：使用独立 `keeppace-sync` 通道与 `kpcsync1_` 分享码，与知衡、知序完全隔离。
- **仅同步数据库 + 跨端智能合并**：仅同步 `health.sqlite`（**严格排除 `.private/ghealth/` OAuth 凭据**）；合并时保留桌面端拉取的 Fitbit 指标（按 `_updated` 取最新），同时对移动端新增的生活标签取并集、保留手记内容；内置进程内同步锁与脏锁自愈。

---

## 开发、校验与构建

### 前置依赖

- Node.js 24+、Rust stable（MSVC x64 / macOS / Linux 工具链）
- 同级目录需检出共享套件仓库 [keep-suite-kit](https://github.com/gameknife/keep-suite-kit)：

```bash
# 目录结构示例
# parent/
# ├── keep-suite-kit/
# └── KeepPace/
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
# 若需将 Google Desktop OAuth 客户端配置内置进 EXE（可选）
.\scripts\build-app.ps1 -GoogleOAuthClientPath '.private\ghealth\client_secret.json'

# 仅在本机已有 .private/ghealth 配置的目录运行时可省略参数
.\scripts\build-app.ps1
```

产物输出为根目录的 `KeepPace.exe`（已开启 `custom-protocol` 内嵌前端资源）。CI 发布可通过 `PERSONAL_HEALTH_GOOGLE_OAUTH_CLIENT_JSON` secret 注入客户端配置。

### Android 构建

前置要求：JDK 17、Android SDK / NDK、`adb` 与 Rust target `aarch64-linux-android`。移动端数据可通过桌面端同步至 COS 后在手机端直接拉取查看与打卡。

```bash
npx tauri android init
python ../keep-suite-kit/scripts/sync-app-icons.py
npx tauri android build
```

---

## Google Health 授权与数据抓取说明

### 配置 Google Health OAuth

在 Google Cloud 启用 Google Health API，配置 External / Testing OAuth 应用并将个人账号加入测试用户，添加以下只读 scope：

- `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly`
- `https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly`
- `https://www.googleapis.com/auth/googlehealth.sleep.readonly`
- `https://www.googleapis.com/auth/googlehealth.location.readonly`（可选，用于导出运动 GPS TCX 轨迹；跳过仍可同步基础健康数据）

创建 **Desktop app** 类型 OAuth 客户端，将下载的 JSON 放至 `.private/ghealth/client_secret.json`（或在构建时通过 `-GoogleOAuthClientPath` 内置），在应用内点击「连接 Fitbit / Google Health」即可通过系统浏览器完成授权。授权仅在登录瞬间开启本机临时回环端口。

### 数据口径与配速规则

- 默认按 `Asia/Singapore`（UTC+8）查询含今天在内的最近 90 天数据（步数、主睡眠与分期、静息心率、HRV、体重、锻炼），心率按 14 天、锻炼按 7 天分批抓取，完整成功后才原子入库，避免不完整快照污染趋势。
- 体重由克换算为 `kg`，锻炼距离由毫米换算为 `km`，有效时长采用 `activeDuration`（不把暂停计入运动时间）。
- 平均配速优先采用官方 `averagePaceSecondsPerMeter`；轨迹点配速基于约 20 秒滑动距离窗口估算，断点超过 90 秒或距离重置处自动重新累计，静止状态显示「静止」，绝不改写原始 GPS 数据。

---

## 知系 · Keep Suite 产品家族

| 产品 | 定位 | 默认色板 | 平台 | 仓库 |
| :--- | :--- | :--- | :--- | :--- |
| **知序 · KeepDesk** | 一屏个人工作台（项目 / 服务 / 行情 / 资讯） | 极光蓝调 (`cobalt`) | 纯桌面 App | [gameknife/KeepDesk](https://github.com/gameknife/KeepDesk) |
| **知衡 · KeepWise** | 个人资产与财富管理 | 翡翠私行 (`emerald`) | 桌面 + Android | [gameknife/KeepWise](https://github.com/gameknife/KeepWise) |
| **知律 · KeepPace** | 个人健康手记（Fitbit / Google Health） | 森系苔绿 (`sage`) | 桌面 + Android | [gameknife/KeepPace](https://github.com/gameknife/KeepPace) |
| **Keep Suite Kit** | 共享品牌资产、Design Tokens、UI 与 COS 同步引擎 | 4 套共享色板 | 跨工程共享 | [gameknife/keep-suite-kit](https://github.com/gameknife/keep-suite-kit) |
