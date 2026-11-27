# PersonalHealth

本地个人健康应用，连接 Google Health / Fitbit Air。界面、数据库和授权凭据都保存在本机。
医学研究功能保留为后续方向，不纳入 MVP。

## 打开应用

Windows 10/11 x64 可双击根目录的 **PersonalHealth.exe**。应用使用系统的 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。请把 EXE 放在当前用户可写的文件夹中。

- 在本项目目录启动时，应用直接沿用已有的数据库、Google 配置和历史快照。
- 把单个 EXE 复制到空目录，即可得到全新应用。如果 EXE 没有内置 OAuth 客户端，首次使用时请按下文配置一次。配置后，点击「连接 Google Health」或「重新连接」会直接打开系统浏览器中的 Google 授权页。确认后应用会自动同步。
- 需要搬走自己的记录时，先关闭应用，再把 EXE、`.private/` 和 `data/` 一起复制到新目录。`.private/` 中包含个人凭据。分发给他人只需 EXE。

## 构建 Windows 绿色版

构建机需安装 Rust stable（MSVC x64）、Visual Studio C++ 构建工具和 Windows SDK。在项目根目录执行：

```powershell
.\scripts\build-app.ps1 -GoogleOAuthClientPath '.private\ghealth\client_secret.json'
```

产物是根目录的 `PersonalHealth.exe`。程序内嵌网页和 SQLite，直接访问 Google Health API。正常运行无需 Node、PowerShell、Chrome 或 ghealth。

构建时指定的 Desktop app 客户端配置会随 EXE 分发。桌面版优先使用 EXE 同目录下 `.private/ghealth/client_secret.json` 中已有的客户端配置，其次使用内置配置。只在本机已有配置的目录中运行时，可以省略构建参数。

GitHub Actions 可通过仓库的 `PERSONAL_HEALTH_GOOGLE_OAUTH_CLIENT_JSON` secret 内置发布用的 Desktop app 客户端配置。未配置这个 secret 时，发布包使用用户本机的 OAuth 客户端配置。用户访问令牌和刷新令牌会在用户授权后保存在本机。

应用使用 Tauri 2 的移动端入口。界面、健康记录解析、快照导入、SQLite 和只读 API 请求可在 Android / iOS 路径复用，移动端数据使用应用私有目录。本次交付 Windows；发布手机端时仍需注册各平台 OAuth 客户端、接入系统授权回调、生成原生工程并签名。桌面端的临时回环回调仅用于桌面授权。参见 [Google 原生应用 OAuth 指南](https://developers.google.com/identity/protocols/oauth2/native-app) 和 [Tauri 移动开发环境](https://v2.tauri.app/start/prerequisites/)。

## MVP 功能

- 健康概览：真实步数、主睡眠、静息心率、HRV；可按日期查看。
- 活动与锻炼：保留主动记录、自动识别与手动录入的来源；按类型和日期筛选，查看运动时长、总时长、距离、平均配速、热量、平均心率和心率区间。
- GPS 轨迹：在锻炼详情中按需读取 TCX 轨迹，显示 OpenStreetMap 底图与路线、起终点、时间轴、轨迹点的配速估算、累计距离与心率，支持地图缩放拖动、回到路线、纯轨迹切换和 JSON 导出。读取结果缓存在 SQLite。
- 身体记录：体重实测趋势、测量时间、手动录入标记和备注；同一天多次测量在列表中全部保留，图表取最后一次，不向未测量日期填充值。
- 趋势：7 / 30 / 90 天与自定义 1–365 天窗口。记录密集时显示 7 日均线，悬停可查看原始读数。尚未采集的日期留空。
- 睡眠：主睡眠、小睡、分期时间线、短暂清醒，以及设备提供的分期摘要。
- 点击右上角「分享成果」，选择指标与日期，可以写一句感想，预览并保存 1080 × 1350 的 PNG 海报。桌面版保存在 EXE 同目录的「分享图片」中，保存后可以打开所在文件夹。同名海报会自动编号。网页版可在支持的浏览器中选择保存位置。
- 海报按原始记录计算阶段成果。步行距离只累计有距离的步行锻炼，体重取每天最后一次实测值。分享曲线保留逐日起伏，记录密集时按小组取均值。中间缺测的日期用虚线插值连接两端实测值，首条记录之前和末条记录之后留白。
- 自定义：每日步数目标、睡眠目标、首页卡片显示偏好。
- 生活记录：按日期保存文字与咖啡、运动、饮酒等生活标签。
- 手动同步默认检查最近 90 天，按账号和数据类型补齐历史缺口。当天每次刷新，跨日后再补查一次前一天。扩大自定义范围时，只补取尚未查过的日期。

桌面应用内通过 Tauri 调用本地数据层。只有 Google 桌面授权期间才会打开临时的本机回调端口。关闭窗口即退出应用。
数据库位于 EXE 同目录下的 `.private/app/health.sqlite`，Google 凭据在 `.private/ghealth/`，原始响应在 `data/`，WebView2 的浏览数据在 `.private/webview/`。

地图采用 OpenStreetMap 标准底图与本地打包的 Leaflet 1.9.4，无需申请地图 Key。
底图按可见视图向 OpenStreetMap 请求，坐标与路线在本机叠加，不向地图服务上传整条轨迹。
OSM 使用 WGS84 地理坐标；应用直接叠加 TCX 原始 GPS，Leaflet 负责 Web Mercator 显示投影，
不会给中国大陆路线额外套用 GCJ-02 偏移。原始数据和导出保持原值。
网络不可用时可以查看纯轨迹；公共底图是尽力提供的服务，不能保证在各网络环境下均可访问。
来源和许可证见 THIRD_PARTY_NOTICES.md。

配速单位为分钟/公里。平均配速优先采用 Google Health 的 `averagePaceSecondsPerMeter`，
缺失时用有效运动时长除以距离；不使用包含暂停的总时长，也不对不同运动的配速取平均。
轨迹点配速使用此前约 20 秒的累计距离变化估算，距离缺失时使用相邻 GPS 点间距离。
不足 5 秒、轨迹分段、超过 90 秒的断点、时间倒退、距离计数重置或异常跳变处重新积累数据，显示为 —；
窗口内距离变化不超过 0.5 米时显示“静止”。估算只用于展示，不改写原始轨迹。

## 运行与验证

仍可用 Node.js 24+ 运行原有浏览器版，或双击 `Start PersonalHealth.cmd`。该模式使用本机 `127.0.0.1:4317` 服务，其同步依赖下文的 CLI 工具。浏览器与桌面端共用同一套前端、快照解析和历史同步规则。

服务端使用 Node.js 内置 HTTP 与 SQLite，前端为本地 HTML / CSS / JavaScript，无运行时 npm 依赖。
开发测试需要先执行 `npm ci`。界面测试使用本机 Chrome 的独立临时配置，不读取个人浏览器资料。

```powershell
npm test
npm run test:ui
cargo test --release --locked --manifest-path src-tauri/Cargo.toml
```

验证覆盖日期归属、缺失值与真实零值、历史合并与重复导入、偏好与备注持久化、核心界面操作、
小窗口布局，以及私密文件与跨站请求隔离。界面测试使用临时的合成数据，不写入个人数据库。

## 原有命令行工具

- CLI 源码：`.tools/google-health-cli`，来源 https://github.com/Google-Health-API/google-health-cli。
- 已编译 CLI：`.tools/ghealth.exe`。
- 接入脚本：`scripts/health.ps1`。
- 凭据：`.private/ghealth/`；数据导出：`data/`。这些目录均在 `.gitignore` 中。

## 配置 Google Health 授权

Google Cloud 项目启用 Google Health API 后，配置 External / Testing 的 OAuth 应用，
把 Google Health 使用的账号加入测试用户，添加以下三个只读 scope：

- `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly`
- `https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly`
- `https://www.googleapis.com/auth/googlehealth.sleep.readonly`

创建 **Desktop app** 类型的 OAuth 客户端，下载客户端 JSON 供构建时使用。使用已配置的桌面版时，用户只需在系统浏览器中完成 Google 授权。

如果下载的 EXE 没有内置客户端，请在 EXE 所在目录下创建 `.private/ghealth/`，将下载的 Desktop app 客户端 JSON 保存为其中的 `client_secret.json`，然后点击「连接 Google Health」或「重新连接」。这是一次性配置，令牌过期后可以直接重新授权。

GPS 为额外的只读能力：需要在 Google Cloud 的 Data Access 中添加
`https://www.googleapis.com/auth/googlehealth.location.readonly`，再由用户在 Google 授权页确认。
GPS 导出同时需要 activity_and_fitness.readonly 和 location.readonly。
已授权的位置 scope 会在重新连接时保留；缺少该权限不会阻止查看锻炼摘要。
官方接口：https://developers.google.com/health/reference/rest/v4/users.dataTypes.dataPoints/exportExerciseTcx

桌面版直接在应用中连接和续期。以下命令供原有命令行模式使用。

```powershell
.\scripts\health.ps1 -Action Configure -ClientSecretPath 'C:\path\to\client_secret.json'
.\scripts\health.ps1 -Action Login
.\scripts\health.ps1 -Action Fetch
```

Login 打开 Google 官方授权页面，由用户选择账号和确认只读授权。
Testing 模式下刷新令牌会在七天后到期，需要重新登录。
官方配置说明：https://developers.google.com/health/setup

## 抓取内容

默认按 Asia/Singapore 查询含今天在内的最近 90 天，保存官方 API JSON：
每日步数、睡眠、每日心率聚合、静息心率、每日 HRV、体重和锻炼。
心率每日聚合按不超过 14 天、锻炼按不超过 7 天分批，其余类型按不超过 90 天分批。睡眠、锻炼等列表会继续读取所有分页。
历史锻炼列表若遇到 Google 的 5xx 错误，会改用官方 reconcile 接口取得权威会话标识，再逐条读取原记录。
此回退会采用 Google 对重叠会话的官方取舍，并保留原记录的来源、备注和指标；不会合成运动记录。
每类数据在 `results[].requests` 中记录实际查询区间。完整查过的历史日期会进入 SQLite 的同步记录，包括已查过但没有体重、锻炼等数据的日期。升级时会从已有账号快照建立这些记录。原始分批响应保存在快照的 `.parts/`。
全部类型与分页成功后才发布完整快照；失败时不会以不完整的数据更新趋势。
体重从克转换为 kg，锻炼距离从毫米转换为 km；有效时长使用接口的 activeDuration，不把暂停算作运动。
`manifest.json` 记录查询范围、行数和分页是否仍有剩余。
当天数据可能尚未完成同步；缺失记录不能按零值解释。

以下命令可离线预览首次同步的完整查询窗口。实际同步会按当前 Google 账号扣除已完成的历史日期。

```powershell
.\scripts\health.ps1 -Action Preview -From 2026-10-29 -To 2026-11-04
```
