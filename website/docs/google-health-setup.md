---
title: Google Health / Fitbit 授权与数据口径
description: 配置 Google Cloud 只读 OAuth 凭据，理解 KeepPace 90 天抓取策略与配速估算规则
---

# Google Health / Fitbit 授权与数据口径

## 配置 Google Health OAuth

在 Google Cloud 启用 **Google Health API**，配置 External / Testing OAuth 应用并将个人账号加入测试用户，添加以下只读 Scope：

- `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly`
- `https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly`
- `https://www.googleapis.com/auth/googlehealth.sleep.readonly`
- `https://www.googleapis.com/auth/googlehealth.location.readonly`（可选，用于导出运动 GPS TCX 轨迹；跳过仍可同步基础健康数据）

创建 **Desktop app** 类型 OAuth 客户端，将下载的 JSON 放至 `.private/ghealth/client_secret.json`（或在构建时通过 `-GoogleOAuthClientPath` 内置），在应用内点击「连接 Fitbit / Google Health」即可通过系统浏览器完成授权。授权仅在登录瞬间开启本机临时回环端口。

## 数据口径与配速规则

- **90 天原子抓取**：默认按 `Asia/Singapore`（UTC+8）查询含今天在内的最近 90 天数据（步数、主睡眠与分期、静息心率、HRV、体重、锻炼），心率按 14 天、锻炼按 7 天分批抓取，完整成功后才原子入库，避免不完整快照污染趋势。
- **不伪造零值**：缺失指标严格留空，保证长期统计与基线对比真实可信。
- **单位与有效时长**：体重由克换算为 `kg`，锻炼距离由毫米换算为 `km`，有效时长采用 `activeDuration`（不把暂停计入运动时间）。
- **轨迹与配速**：平均配速优先采用官方 `averagePaceSecondsPerMeter`；轨迹点配速基于约 20 秒滑动距离窗口估算，断点超过 90 秒或距离重置处自动重新累计，静止状态显示「静止」，绝不改写原始 GPS 数据。
