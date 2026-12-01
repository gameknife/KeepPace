---
title: 本地隐私与 COS 端到端加密同步
description: KeepPace 本地目录布局、地图隐私策略以及基于 keep-sync-cos 的多端同步设计
---

# 本地隐私与 COS 端到端加密同步

## 本地目录结构（桌面便携模式）

所有文件位于 `KeepPace.exe` 同目录（Android 移动端使用应用私有目录）：

| 路径 | 用途 | 是否参与 COS 同步 |
| :--- | :--- | :--- |
| `.private/app/health.sqlite` | 健康数据库（指标、运动、睡眠、体重、手记、TCX 缓存） | 是（密文快照） |
| `.private/sync/` | COS 同步配置与元信息 | 否 |
| `.private/ghealth/` | Google OAuth 凭据与令牌 | **严格否（永不同步）** |
| `.private/webview/` | WebView2 隔离缓存目录 | 否 |
| `data/` | 原始快照归档 | 否 |
| `分享图片/` | `1080 × 1350` 双主题导出海报（前缀 `KeepPace-`） | 否 |

## 地图与轨迹隐私

OpenStreetMap 底图仅按当前视口加载瓦片，原始 WGS84 GPS 路线在本机打包的 Leaflet 层叠加，不向地图服务上传任何轨迹，也不对大陆坐标额外套用 GCJ-02 偏移。

## 多端 COS 端到端加密同步

基于共享 crate `keep-sync-cos` 实现桌面端与 Android 移动端数据同步：

- **端到端加密**：使用 `Argon2id`（按 `keeppace-sync-key::{workspace_id}` 派生密钥）+ `XChaCha20-Poly1305` 加密快照 + `BLAKE3` 完整性校验。
- **独立通道隔离**：使用独立 `keeppace-sync/{workspace_id}` 通道、`kpcsync1_` 分享码与 `.kpcsnap` 快照格式，与知衡、知序完全隔离。
- **跨端智能合并**：仅同步 `health.sqlite`；合并时保留桌面端拉取的 Fitbit 指标（按 `_updated` 取最新），同时对移动端新增的生活标签取并集并保留手记内容；内置进程内同步锁与脏锁自愈。
