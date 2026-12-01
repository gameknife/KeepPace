---
title: 技术架构与套件集成
description: KeepPace 技术栈组成、双端布局以及与 keep-suite-kit 的协同机制
---

# 技术架构与套件集成

## 核心技术栈

- **原生壳层**：Tauri 2 + Rust stable（Windows / macOS / Linux + Android）
- **前端工程**：React 19 + TypeScript 5.8 + Vite 7
- **本地存储**：SQLite（`.private/app/health.sqlite`）
- **地图引擎**：本地打包 Leaflet + OpenStreetMap

## 双端安静布局

- **桌面端**：34px 全留空悬浮标题栏（`OverlayTitlebar`）+ 4 视图安静侧栏（今天 / 运动与足迹 / 睡眠与恢复 / 身体与趋势），支持一键导出双主题分享海报。
- **Android 移动端**：共享 `MobileHeader` 顶栏 + `今天 / 运动 / 睡眠 / 趋势` 4 项安静底部栏，专注随时查看指标与零阻力打卡。

## 与 keep-suite-kit 的协同

KeepPace 与知序 KeepDesk、知衡 KeepWise 共同依赖 [keep-suite-kit](https://github.com/gameknife/keep-suite-kit)：

- `@keep-suite/brand`：提供 `@3x` 静态固化品牌字标与多端图标。
- `@keep-suite/tokens`：提供玉瓷浅色 / 曜石深色 × 4 套共享色板（KeepPace 默认 `sage` 森系苔绿）。
- `@keep-suite/ui`：提供 `OverlayTitlebar`、`BrandLockup`、`UtilityCluster`、`MobileHeader`、`FocusSheet` 与 `CosSyncPanel`。
- `keep-tauri-core` & `keep-sync-cos`：统一便携路径解析、WebView2 隔离与端到端加密 COS 同步引擎。
