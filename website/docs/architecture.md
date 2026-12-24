---
title: 技术架构
description: KeepPace 的目录结构、数据流动与测试，以及和 Keep Suite 共用的部分。
---

# 技术架构

## 目录结构

```text
src/                前端：React 19、TypeScript、Vite
src-tauri/          本机部分：Rust、Tauri 2、SQLite
legacy/             早期的本地网页版，仅供参考
scripts/            打包与检查脚本
docs/               开发文档
website/            这个网站的内容
CHANGELOG.md        更新日志，也是发布说明的来源
```

## 数据怎么流动

1. Rust 侧完成 Google 授权并读取数据，每次取最近 90 天，全部成功后才写入 SQLite。
2. `src/domain/` 把原始记录算成页面需要的数值：日期归属、热力图、配速、轨迹与趋势插值。这部分有单元测试。
3. 页面与海报直接使用这些结果。地图由内置的 Leaflet 绘制，底图来自 OpenStreetMap。

```bash
npm test             # 健康计算
npm run test:rust    # 授权、存储与同步合并
npm run test:legacy  # 早期网页版的界面测试
```

## 与套件共用的部分

知衡、知律、知脉与知序共用 [keep-suite-kit](https://github.com/gameknife/keep-suite-kit)，每个仓库只保留自己的功能：

| 模块 | 提供什么 |
| :--- | :--- |
| `@keep-suite/brand` | 图标与字标 |
| `@keep-suite/tokens` | 色板、字号、圆角与内置衬线字体 |
| `@keep-suite/ui` | 窗口外壳、侧栏、页面封面、同步面板与更新提示 |
| `@keep-suite/site` | 这个网站的外观与版式 |
| `keep-tauri-core` | 数据位置、窗口、签名校验与原地更新 |
| `keep-sync-cos` | 端到端加密同步 |
| GitHub 工作流 | 检查、发布与网站部署 |
