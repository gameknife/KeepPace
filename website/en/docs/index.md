---
title: Documentation Overview
description: Official guides for KeepPace covering installation, Google Health OAuth, privacy, and architecture
---

# KeepPace Documentation

Welcome to the official documentation for **KeepPace (知律)**—a calm, local-first personal health journal connecting Google Health / Fitbit Air, part of the **Keep Suite** family.

## Guide Map

- **[Installation & Build](./getting-started)**: Portable Windows usage, sibling `keep-suite-kit` setup, local dev/tests, single-EXE packaging, and Android builds.
- **[Google Health / Fitbit Setup](./google-health-setup)**: Read-only OAuth scopes, 90-day atomic fetch pipeline, and pace calculation rules.
- **[Privacy & COS Sync](./sync-and-privacy)**: Portable directory layout, local-only OAuth isolation, and `Argon2id + XChaCha20-Poly1305` encrypted sync.
- **[Architecture & Suite Kit](./architecture)**: Tauri 2 + Rust + SQLite design and integration with `keep-suite-kit`.

## Quick Commands

```bash
# 1. Clone and build sibling keep-suite-kit
git clone https://github.com/gameknife/keep-suite-kit.git ../keep-suite-kit
cd ../keep-suite-kit && npm install && npm run build

# 2. Develop & test KeepPace
cd ../KeepPace && npm install
npm run build
npm test
npm run test:rust
npx tauri dev
```
