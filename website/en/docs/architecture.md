---
title: Architecture & Keep Suite Integration
description: Tech stack, dual-platform calm UI, and shared keep-suite-kit modules in KeepPace
---

# Architecture & Keep Suite Integration

## Tech Stack

- **Native Shell**: Tauri 2 + Rust stable (Windows / macOS / Linux + Android)
- **Frontend**: React 19 + TypeScript 5.8 + Vite 7
- **Local Store**: SQLite (`.private/app/health.sqlite`)
- **Maps**: Bundled Leaflet + OpenStreetMap

## Shared Keep Suite Kit

KeepPace shares visual tokens, baked brand assets, window shell primitives, and encrypted sync with KeepDesk and KeepWise through [keep-suite-kit](https://github.com/gameknife/keep-suite-kit):

- `@keep-suite/brand`: `@3x` baked wordmarks and multi-platform app icons
- `@keep-suite/tokens`: Porcelain Light / Obsidian Dark × 4 shared palettes (default: `sage`)
- `@keep-suite/ui`: `OverlayTitlebar`, `BrandLockup`, `UtilityCluster`, `MobileHeader`, `FocusSheet`, and `CosSyncPanel`
- `keep-tauri-core` & `keep-sync-cos`: Portable path handling, WebView2 isolation, and encrypted COS synchronization
