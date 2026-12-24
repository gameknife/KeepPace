---
title: Install and update
description: Install KeepPace on Windows or macOS, take the first steps, update, move to another computer or build from source.
---

# Install and update

## Download

| System | File | What to do |
| :--- | :--- | :--- |
| Windows 10 / 11 (x64) | [KeepPace-windows-x64.exe](https://github.com/gameknife/KeepPace/releases/latest/download/KeepPace-windows-x64.exe) | Put it in a writable folder and open it |
| macOS 11+ (Apple silicon and Intel) | [KeepPace-macos-universal.dmg](https://github.com/gameknife/KeepPace/releases/latest/download/KeepPace-macos-universal.dmg) | Open it and drag the app to Applications |

The Windows version uses the built-in WebView2, so there is no installer. Older versions and checksums are on [GitHub Releases](https://github.com/gameknife/KeepPace/releases). The interface is in Chinese.

::: tip First launch on macOS
The app is not notarised by Apple yet. Right-click KeepPace in Finder and choose **Open**. If macOS still says it is damaged, run:

```bash
xattr -cr /Applications/KeepPace.app
```
:::

## First steps

1. Press **连接 Fitbit** (Connect) and sign in to Google in the browser. Every permission is read-only. If Google says the app is unverified or your account has no access, follow [Connect Google Health](./google-health-setup) to use your own client.
2. When it has finished, **今天** (Today) shows your year of steps, last night’s sleep and recent workouts.
3. To note how you felt, press **记一笔** (Quick entry) in the sidebar and choose a tag or write a line.

## Updates

The app looks for a new version when it starts. Choose **更新并重启** (Update and restart) and it replaces itself in place, leaving your data alone. Every download is checked against a signature and is not installed if it doesn’t match.

## Where your data lives

On Windows your records sit next to the program in `.private/` and `data/`, with exported posters in `分享图片/`. To move to another computer, quit the app and copy these folders along with `KeepPace.exe`. When sharing the app with someone else, send `KeepPace.exe` alone, without the folders.

## Build from source

You need Node.js 22, stable Rust and [keep-suite-kit](https://github.com/gameknife/keep-suite-kit) checked out next to the app.

```bash
git clone https://github.com/gameknife/keep-suite-kit.git
git clone https://github.com/gameknife/KeepPace.git
cd keep-suite-kit && npm install && npm run build
cd ../KeepPace && npm install
npx tauri dev
```

Before committing:

```bash
npm run build
npm test  # unit tests for the health calculations
npm run test:rust  # Rust tests
```

To package a single program, use PowerShell on Windows, or `./scripts/build-app.sh` on macOS and Linux:

```powershell
.\scripts\build-app.ps1 -GoogleOAuthClientPath '.private\ghealth\client_secret.json'
```

`-GoogleOAuthClientPath` bundles your own Google desktop client. Without it the app still builds and reads `.private/ghealth/client_secret.json` at run time.

### Android

The phone interface has no published package yet, so you build it yourself with JDK 17, the Android SDK / NDK and the Rust target `aarch64-linux-android`.

```bash
npx tauri android init
python ../keep-suite-kit/scripts/sync-app-icons.py
npx tauri android build
```
