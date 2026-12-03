---
title: 技术架构与套件集成
description: KeepPace 技术栈组成、森系手记纸本布局以及与 keep-suite-kit 的协同机制
---

# 技术架构与套件集成

## 核心技术栈

- **原生壳层**：Tauri 2 + Rust stable（Windows / macOS / Linux + Android）
- **前端工程**：React 19 + TypeScript 5.8 + Vite 7
- **本地存储**：SQLite（`.private/app/health.sqlite`）
- **地图引擎**：本地打包 Leaflet + OpenStreetMap，支持极简地图与纯轨迹双模式
- **手记海报引擎**：HTML Canvas 离屏渲染 `1080 × 1350 / 1440` 纸本浅色 / 林间夜读封面海报（路线公里标点、长期趋势、年度热力图）

## 双端安静布局

- **桌面端**：34px 全留空悬浮标题栏（`OverlayTitlebar`）+ `CoverPlate` 羊齿草纸本扉页 + 4 视图安静侧栏（今天 / 运动与足迹 / 睡眠与恢复 / 身体与趋势），支持日内小时节律、GPS 轨迹回放、游泳分趟与一键分享手记海报。
- **Android 移动端**：共享 `MobileHeader` 顶栏 + `今天 / 运动 / 睡眠 / 趋势` 4 项安静底部栏，专注随时查看指标与零阻力打卡。

## 与 keep-suite-kit 的协同

KeepPace 与知衡 KeepWise、知序 KeepDesk、知脉 KeepFlow 共同依赖 [keep-suite-kit](https://github.com/gameknife/keep-suite-kit)：

- `@keep-suite/brand`：提供思源宋体 + Inter 矢量 SVG 品牌字标与多端图标。
- `@keep-suite/tokens`：提供森系手记纸本浅色 / 夜读深色 × 4 套共享色板（KeepPace 默认 `sage` 森绿）与内置 `Keep Serif` 衬线字体。
- `@keep-suite/ui`：提供 `OverlayTitlebar`、`CoverPlate`、`BrandLockup`、`UtilityCluster`、`MobileHeader`、`FocusSheet`、`CosSyncPanel` 与签名更新组件 `UpdatePrompt`。
- `keep-tauri-core` & `keep-sync-cos`：统一便携路径解析、WebView2 隔离、minisign 原位自动更新与端到端加密 COS 同步引擎。
