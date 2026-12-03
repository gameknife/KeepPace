---
title: Architecture & Keep Suite Integration
description: Tech stack, paper-toned dual-platform UI, poster canvas engine, and keep-suite-kit modules in KeepPace
---

# Architecture & Keep Suite Integration

## Tech Stack

- **Native Shell**: Tauri 2 + Rust stable (Windows / macOS / Linux + Android)
- **Frontend**: React 19 + TypeScript 5.8 + Vite 7
- **Local Store**: SQLite (`.private/app/health.sqlite`)
- **Maps**: Bundled Leaflet + OpenStreetMap with map and clean track-only modes
- **Poster Renderer**: Offscreen Canvas generating `1080 × 1350 / 1440` Light Paper & Forest Night cover posters (routes with km markers, trends, annual heatmaps)

## Shared Keep Suite Kit

KeepPace shares visual tokens, brand assets, window primitives, auto-updates and encrypted sync with KeepWise, KeepDesk and KeepFlow through [keep-suite-kit](https://github.com/gameknife/keep-suite-kit):

- `@keep-suite/brand`: Vector SVG wordmarks and multi-platform app icons
- `@keep-suite/tokens`: Paper Light / Night Dark × 4 shared palettes (default: `sage`) and bundled `Keep Serif` typography
- `@keep-suite/ui`: `OverlayTitlebar`, `CoverPlate`, `BrandLockup`, `UtilityCluster`, `MobileHeader`, `FocusSheet`, `CosSyncPanel`, and `UpdatePrompt`
- `keep-tauri-core` & `keep-sync-cos`: Portable path handling, WebView2 isolation, minisign in-place updater, and encrypted COS synchronization
