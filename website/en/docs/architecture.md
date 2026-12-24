---
title: Architecture
description: How KeepPace is laid out, how data flows, how it is tested and what it shares with the Keep Suite.
---

# Architecture

## Layout

```text
src/                Frontend: React 19, TypeScript, Vite
src-tauri/          Native side: Rust, Tauri 2, SQLite
legacy/             The early local web version, for reference
scripts/            Packaging and checks
docs/               Development notes
website/            The content of this website
CHANGELOG.md        Release notes, used on GitHub and here
```

## How data flows

1. The Rust side handles Google sign-in and reads the last 90 days. Nothing is written to SQLite until every request has succeeded.
2. `src/domain/` turns raw records into what the pages show: day boundaries, heatmaps, pace, tracks and trend interpolation. This part is unit-tested.
3. Pages and posters use those results directly. Maps are drawn by a bundled Leaflet over OpenStreetMap tiles.

```bash
npm test             # health calculations
npm run test:rust    # sign-in, storage and sync merging
npm run test:legacy  # interface tests of the early web version
```

## Shared with the suite

KeepWise, KeepPace, KeepFlow and KeepDesk all build on [keep-suite-kit](https://github.com/gameknife/keep-suite-kit), so each repository only holds its own features:

| Module | Provides |
| :--- | :--- |
| `@keep-suite/brand` | Icons and wordmarks |
| `@keep-suite/tokens` | Palettes, type scale, radii and the bundled serif |
| `@keep-suite/ui` | Window shell, sidebar, page covers, sync panel and update prompt |
| `@keep-suite/site` | The look and layout of this website |
| `keep-tauri-core` | Data locations, windows, signature checks and in-place updates |
| `keep-sync-cos` | End-to-end encrypted sync |
| GitHub workflows | Checks, releases and website deployment |
