# PersonalHealth — Google Health 只读数据与功能扩展计划

> 状态：Phase 0–3 已全部实现并通过单元测试、UI 测试与 Rust 测试  
> 制定日期：2026-11-30  
> 适用范围：PersonalHealth 桌面端（Tauri）与本机网页端（Node）

---

## 1. 规划原则与边界

本计划聚焦于在**不增加任何 Google OAuth 权限、不引入任何写入操作**的前提下，充分挖掘现有授权范围内 Google Health API v4 可获取的健康数据，丰富个人日常健康洞察与复盘体验。

### 1.1 复用现有权限（零新增 Scope）
仅复用当前已配置的只读 Scope（见 `src-tauri/src/google.rs`）：
- `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly`
- `https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly`
- `https://www.googleapis.com/auth/googlehealth.sleep.readonly`
- `https://www.googleapis.com/auth/googlehealth.location.readonly`

### 1.2 明确排除 / 暂缓项
以下内容**不纳入本计划**：
- **能量摄入与饮食/饮水**（`nutrition-log`、`hydration-log`、`food`、`food-measurement-unit`）：依赖手动录入，且需要新增 `nutrition.readonly`。
- **血糖数据**（`blood-glucose`）：当前无数据来源。
- **任何写入 / 本地回写录入功能**（`create` / `update` / `delete`）：暂缓，避免误操作破坏 Google Health 原始记录。
- **需要新增只读权限的接口**：心电图（`ecg.readonly`）、不规则心律提醒（`irn.readonly`）、用户档案（`profile.readonly`）、系统设置与设备列表（`settings.readonly` 等）。

### 1.3 数据诚实与体验原则
沿用项目既有规范：
- **不合成、不填充**：缺失日期留空，严格区分“未采集”与“真实零值”。
- **无数据优雅降级**：即使针对未来换设备或他人使用，若某个账号不产出某项指标，界面也自动隐藏对应区块。

---

## 2. Phase 0 实测探测结果（2026-11-30，设备：Fitbit Air）

使用本地只读凭据对 27 项零权限候选数据类型完成抽样查询，全部 27 项接口均成功响应（无权限报错）。

### 2.1 确认有真实数据（保留并纳入后续阶段）

| 分类 | DataType ID | 查询窗口与操作 | 实测返回量 | 关键可用字段 | 建议纳入阶段 |
| :--- | :--- | :--- | :---: | :--- | :---: |
| **生理恢复** | `daily-sleep-temperature-derivations` | 30天 `list` | **29 天** | 夜间体温、30天基线温度、30天相对标准差 | Phase 1 |
| **生理恢复** | `daily-respiratory-rate` | 30天 `list` | **29 天** | 每日呼吸率（次/分） | Phase 1 |
| **生理恢复** | `respiratory-rate-sleep-summary` | 30天 `list` | **79 条** | 睡眠各分期呼吸率摘要 | Phase 1（按需） |
| **生理恢复** | `daily-oxygen-saturation` | 30天 `list` | **25 天** | 血氧均值、下限、上限、标准差 | Phase 1 |
| **生理恢复** | `oxygen-saturation` | 7天 `list` | **100+ 条** | 夜间逐点血氧采样 | Phase 3（按需） |
| **身体基础** | `height` | 365天 `list` | **2 条** | 身高（mm），可与体重联动计算 BMI | Phase 2 |
| **活动强度** | `active-zone-minutes` | 30天 `daily-rollup` | **28 天** | 燃脂/有氧/峰值三区间分钟数 | Phase 2 |
| **活动强度** | `active-minutes` | 13天 `daily-rollup` | **13 天** | 轻/中/剧烈活动分钟数（14天上限） | Phase 2 |
| **活动强度** | `time-in-heart-rate-zone` | 30天 `daily-rollup` | **30 天** | 每日各心率区间停留时长 | Phase 2 |
| **活动强度** | `daily-heart-rate-zones` | 30天 `reconcile` | **30 天** | 每日个性化心率区间 bpm 边界 | Phase 2 |
| **活动能耗** | `active-energy-burned` | 30天 `daily-rollup` | **30 天** | 每日活动消耗（kcal） | Phase 2 |
| **活动能耗** | `total-calories` | 13天 `daily-rollup` | **13 天** | 每日总消耗（kcal，14天上限） | Phase 2 |
| **活动能耗** | `calories-in-heart-rate-zone` | 13天 `daily-rollup` | **13 天** | 各心率区间消耗（kcal，14天上限） | Phase 2（可选） |
| **全天位移** | `distance` | 30天 `daily-rollup` | **30 天** | 全天总距离（mm → km） | Phase 2 |
| **日内节律** | `steps`（小时级） | 3天 `rollup 3600s` | **65 小时** | 每小时步数 | Phase 3（按需） |
| **日内节律** | `heart-rate`（小时级） | 3天 `rollup 3600s` | **65 小时** | 每小时心率 avg / min / max | Phase 3（按需） |
| **日内节律** | `sedentary-period` | 14天 `list` | **100+ 条** | 久坐时段精确起止时间 | Phase 3（按需） |
| **日内节律** | `activity-level` | 3天 `list` | **100+ 条** | 分钟级活动强度分级 | Phase 3（可选） |
| **专项运动** | `swim-lengths-data` | 90天 `list` | **100+ 条** | 游泳逐趟时间、泳姿与划水次数 | Phase 3 |

### 2.2 实测确认无数据（已从计划裁剪）
当前设备与账号以下类型返回 0 条，**不再投入同步与 UI 开发**：
- `body-fat`（体脂率）
- `core-body-temperature`（核心体温）
- `basal-energy-burned`（基础代谢独立流，已有 `total-calories` 与 `active-energy-burned`）
- `floors`（爬楼层数）
- `altitude`（海拔爬升）
- `daily-vo2-max` / `vo2-max` / `run-vo2-max`（最大摄氧量）

---

## 3. 修订后的分阶段实施路线图

### Phase 1：生理恢复基线与生活习惯洞察（最高优先级）
**数据接入**（全部为 90 天分批的轻量级每日摘要，同步开销极低）：
- `daily-sleep-temperature-derivations`
- `daily-respiratory-rate`
- `daily-oxygen-saturation`
- （可选）`respiratory-rate-sleep-summary`

**功能设计**：
1. **生理恢复与基线偏离面板**：
   - 将现有 **静息心率 + HRV + 主睡眠** 与新增的 **夜间皮肤温差（直接利用 API 返回的 `baselineTemperatureCelsius` 与 `relativeNightlyStddev30dCelsius`）+ 呼吸频率 + 血氧 SpO2** 整合展示。
   - 当多项生理指标同时偏离个人基线（如皮肤温度高于基线 + RHR 上升 + HRV 下降）时，温和提示身体可能处于疲劳或恢复期（非医疗诊断）。
2. **睡眠详情增强**：
   - 在单次主睡眠详情中叠加展示当晚的血氧均值/下限、呼吸频率与皮肤温差。
3. **生活标签 × 生理指标复盘**：
   - 基于本地 `notes` 中的生活标签（`alcohol`、`late`、`caffeine`、`unwell`、`tired`、`exercise`、`good_mood` 等），计算“带该标签的日子 vs 其余日子”在当晚/次日 HRV、RHR、睡眠时长与皮肤温差上的均值对比（样本数不足时明确标注）。

---

### Phase 2：活动强度、能耗、全天距离与 BMI
**数据接入**：
- 90 天分批：`active-zone-minutes`、`time-in-heart-rate-zone`、`daily-heart-rate-zones`、`active-energy-burned`、`distance`、`height`
- 14 天分批：`total-calories`、`active-minutes`（按需可选 `calories-in-heart-rate-zone`）

**功能设计**：
1. **每周有氧强度进度**：
   - 用 `active-zone-minutes`（拆分为燃脂/有氧/峰值）追踪每周中高强度有氧目标（默认 150 分钟，可在偏好中设置）。
   - 用 `time-in-heart-rate-zone` + `daily-heart-rate-zones` 展示每日各心率区间停留时长及对应的个人 bpm 范围。
2. **全天活动与客观能耗**：
   - 补充展示每日全天总距离（区别于仅统计步行锻炼的距离）、活动消耗、总消耗及轻/中/剧烈活动分钟数（纯客观展示，不做热量摄入/缺口）。
3. **身体页 BMI 自动展示**：
   - 用 `height`（实测已有记录）结合体重自动计算并展示当前 BMI 与变化趋势（因无体脂数据，暂不做体脂/瘦体重）。
4. **热力图与分享海报扩展**：
   - 为年度热力图与阶段手记海报新增「活跃区间分钟数」「全天总距离」「每日总消耗」等可选指标。

---

### Phase 3：24 小时日内节律与游泳专项分析
**数据接入（按需拉取 + 本地缓存，不拖慢常规 90 天同步）**：
- 单日/近 7 天按需：`steps`（`rollup 3600s`）、`heart-rate`（`rollup 3600s`）、`sedentary-period`、（可选）`oxygen-saturation`
- 锻炼详情按需：`swim-lengths-data`（在打开某次游泳锻炼详情时，参考现有 TCX 轨迹按需拉取并缓存）

**功能设计**：
1. **单日 24 小时节律与久坐关怀**：
   - 点开某一天可查看 24 小时步数柱状分布、每小时心率区间带（min/avg/max）与最长连续久坐时段。
   - **夜间心率下探（Sleep Dip）**：结合主睡眠时间窗口与小时级心率，展示睡眠心率低于日间静息心率的程度，反映夜间修复质量。
2. **游泳锻炼专项详情**：
   - 因为实测账号有丰富的 `swim-lengths-data`（90 天 100+ 条），在游泳类型的锻炼详情弹窗中展示逐趟耗时、泳姿分布、总趟数与平均划水次数/效率。

---

## 4. 技术架构对齐方案

沿用桌面端（Rust + Tauri）与网页端（Node）共享前端模型与同步规划的架构：

1. **只读 API 白名单（`src-tauri/src/google.rs`）**
   - `LOGIN_SCOPES` 保持不变。
   - 在 `Google::read` 白名单中按阶段放行对应只读资源路径（`dataPoints`、`dataPoints:dailyRollUp`、`dataPoints:rollup`、`dataPoints:reconcile`）。
2. **分层同步策略（`src/domain/history.js`、`legacy/server/history-sync.mjs`）**
   - 每日汇总指标进入常规 90 天增量同步与 `sync_days` 缺口补齐（严格遵循 14 天 / 90 天分批上限）。
   - 日内小时级节律、久坐明细与游泳逐趟数据采用**按需查询 + SQLite 缓存**（类似现有 GPS 轨迹 `routes` 表），避免拉慢常规同步。
3. **本地数据存储（`src/domain/health-model.js`、`src-tauri/schema.sql`、`legacy/server/store.mjs`、`src-tauri/src/store.rs`）**
   - 每日汇总指标直接合入 `days.payload` JSON 并递增 `parser_version`，兼容既有数据库。
   - `height` 可与体重一同存入 `measurements` 或单独存最新有效值。
   - 按需缓存的日内节律与游泳逐趟数据新增轻量缓存表（如 `intraday_cache`、`swim_details`）。
4. **验证策略**
   - 每个 Phase 完成后运行现有三套测试：`npm test`、`npm run test:ui`、`cargo test --release --locked`。
