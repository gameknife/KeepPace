---
title: Install, Updates & Build Guide
description: Download KeepPace prebuilt releases, signed in-place auto-updates, local development, and Android builds
---

# Install, Updates & Build Guide

## Download & Run

Download the latest release from [GitHub Releases](https://github.com/gameknife/KeepPace/releases):

- **Windows 10/11 (x64)**: Download `KeepPace-windows-x64.exe`, drop it into any writable folder and double-click to launch (portable, requires Microsoft Edge WebView2 Runtime). Automatically initializes `.private/app/health.sqlite` and `.private/webview/` beside the executable.
- **macOS 11+ (Apple silicon & Intel)**: Download `KeepPace-macos-universal.dmg` and drag `KeepPace.app` into Applications.

> **First launch on macOS**: The app is not notarized by Apple yet. Right-click `KeepPace.app` in Finder and choose **Open** (or run `xattr -cr /Applications/KeepPace.app` if macOS reports it as damaged).

## Signed Built-in Updates

Desktop builds include an in-place updater powered by `keep-tauri-core`:

- Checks GitHub Releases (`latest.json`) on startup and prompts through the built-in `UpdatePrompt`.
- Verifies every download against the embedded Keep Suite `minisign` public key before installing.
- Replaces the `.exe` or `.app` bundle atomically in place while preserving your local health database and OAuth tokens.

## Build from Source

### Prerequisites

- Node.js 24+ and Rust stable toolchain
- Sibling checkout of [keep-suite-kit](https://github.com/gameknife/keep-suite-kit):

```bash
git clone https://github.com/gameknife/keep-suite-kit.git ../keep-suite-kit
cd ../keep-suite-kit && npm install && npm run build
```

### Local Development & Tests

```bash
npm install
npm run build
npm test            # 45 domain algorithm tests (attribution, heatmaps, pace, tracks)
npm run test:rust   # Rust unit tests (OAuth callback & health.sqlite cross-device merge)
npx tauri dev
```

### Windows Single-Executable Build

```powershell
# Optional: embed Google Desktop OAuth client JSON into the binary
.\scripts\build-app.ps1 -GoogleOAuthClientPath '.private\ghealth\client_secret.json'

# Or omit the flag when running with a local .private/ghealth folder
.\scripts\build-app.ps1
```

### Android Build

Requires JDK 17, Android SDK/NDK, `adb`, and Rust target `aarch64-linux-android`.

```bash
npx tauri android init
python ../keep-suite-kit/scripts/sync-app-icons.py
npx tauri android build
```
