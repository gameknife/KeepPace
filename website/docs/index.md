---
title: 文档总览
description: 知律 · KeepPace 使用手册、Google Health / Fitbit 授权与端到端加密同步文档
---

# 知律 · KeepPace 文档手册

欢迎阅读 **知律 · KeepPace** 官方文档。KeepPace 是一款本地优先的个人健康手记原生应用，连接 Google Health / Fitbit Air，隶属于 **知系 · Keep Suite** 产品家族。

## 文档导航

- **[安装与构建指南](./getting-started)**：Windows 便携运行、同级 `keep-suite-kit` 环境准备、源码开发、单文件构建与 Android 构建。
- **[Google Health / Fitbit 授权](./google-health-setup)**：OAuth Desktop 应用配置、4 项只读 Scope 说明、90 天抓取策略与配速口径。
- **[本地隐私与 COS 同步](./sync-and-privacy)**：便携目录结构、`.private/ghealth/` 隔离策略、`Argon2id + XChaCha20-Poly1305` 同步与跨端合并机制。
- **[技术架构与套件集成](./architecture)**：Tauri 2 + Rust + SQLite 架构，以及与 `keep-suite-kit` 的视觉与代码复用设计。

## 常用命令速查

```bash
# 1. 准备同级共享套件 keep-suite-kit
git clone https://github.com/gameknife/keep-suite-kit.git ../keep-suite-kit
cd ../keep-suite-kit && npm install && npm run build

# 2. 开发与单元测试
cd ../KeepPace && npm install
npm run build
npm test
npm run test:rust
npx tauri dev
```
