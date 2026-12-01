import { useMemo } from "react";
import { ChevronDown, Info, NotebookPen, Scale, TrendingUp } from "lucide-react";
import { bodyMilestones, computeBmi } from "../../public/assistant.js";
import { dailyWeights } from "../../public/trend-image.js";
import type { HealthDashboard, HealthDay, MetricKey } from "../types";
import { dateLabel, durationText, fmtClock, valid, valueText } from "../utils/format";
import { InsightsPanel } from "./InsightsPanel";
import { TrendChart, TrendPanel } from "./TrendChart";

export interface BodyTrendsViewProps {
  dashboard: HealthDashboard;
  periodDays: HealthDay[];
  rangeDays: number;
  selectedDate: string;
  metric: MetricKey;
  isMobile: boolean;
  privacyMasked: boolean;
  onChangeMetric: (m: MetricKey) => void;
  onSelectDate: (date: string) => void;
  onOpenHealthSettings: () => void;
  onOpenShare: () => void;
}

interface MilestonesResult {
  empty: boolean;
  items: Array<{ label: string; value: string; detail: string }>;
  goal: { target: number; remaining: number; reached: boolean; progress: number } | null;
}

export function BodyTrendsView({
  dashboard,
  periodDays,
  rangeDays,
  selectedDate,
  metric,
  isMobile,
  privacyMasked,
  onChangeMetric,
  onSelectDate,
  onOpenHealthSettings,
  onOpenShare,
}: BodyTrendsViewProps) {
  const mask = (v: string, placeholder = "••••") => (privacyMasked ? placeholder : v);

  const rangeWeights = useMemo(() => {
    if (!periodDays.length) return dashboard.weights;
    const start = periodDays[0].date;
    const end = periodDays.at(-1)!.date;
    return dashboard.weights.filter((w) => w.date >= start && w.date <= end);
  }, [dashboard.weights, periodDays]);

  const latestWeight = useMemo(() => {
    const upToSelected = dashboard.weights.filter((w) => w.date <= selectedDate).at(-1);
    return upToSelected ?? dashboard.weights.at(-1) ?? null;
  }, [dashboard.weights, selectedDate]);

  const firstWeight = rangeWeights[0];
  const lastWeight = rangeWeights.at(-1);
  const weightChange =
    firstWeight && lastWeight && firstWeight.id !== lastWeight.id
      ? lastWeight.kg - firstWeight.kg
      : null;

  const weightChartDays = useMemo(() => {
    const byDate = dailyWeights(rangeWeights) as Map<string, number>;
    return periodDays.map((d) => ({ date: d.date, weight: byDate.get(d.date) ?? null }));
  }, [rangeWeights, periodDays]);

  const milestones = useMemo(
    () =>
      bodyMilestones(
        dashboard.weights,
        rangeWeights,
        dashboard.preferences.weightGoal as never,
      ) as MilestonesResult,
    [dashboard.weights, rangeWeights, dashboard.preferences.weightGoal],
  );

  const bmi = useMemo(
    () =>
      latestWeight
        ? (computeBmi(latestWeight.kg, dashboard.latestHeightCm) as {
            bmi: number;
            category: string;
          } | null)
        : null,
    [latestWeight, dashboard.latestHeightCm],
  );

  const dailyRows = useMemo(() => {
    const known = new Set(dashboard.days.map((d) => d.date));
    return periodDays.filter((d) => known.has(d.date)).reverse();
  }, [periodDays, dashboard.days]);

  return (
    <>
      {/* Body Summary Cards */}
      <section className={isMobile ? "pace-mobile-vitals" : "pace-metrics-grid"}>
        <article className="pace-card">
          <div className="pace-metric-head">
            <span>最新体重</span>
            <Scale size={14} />
          </div>
          <div className="pace-metric-val ks-tnum">
            {mask(latestWeight ? valueText(latestWeight.kg, 2) : "—", "••.•")}
            <small>kg</small>
          </div>
          <div className="ks-sync-muted" style={{ marginTop: 6 }}>
            {latestWeight
              ? `${dateLabel(latestWeight.date)} ${fmtClock(latestWeight.at)}`
              : "还没有体重记录"}
          </div>
        </article>

        <article className="pace-card">
          <div className="pace-metric-head">
            <span>近 {rangeDays} 天变化</span>
            <TrendingUp size={14} />
          </div>
          <div className="pace-metric-val ks-tnum">
            {mask(
              weightChange === null
                ? "—"
                : `${weightChange > 0 ? "+" : ""}${valueText(weightChange, 2)}`,
              "••",
            )}
            <small>kg</small>
          </div>
          <div className="ks-sync-muted" style={{ marginTop: 6 }}>
            {firstWeight && lastWeight && firstWeight.id !== lastWeight.id
              ? `${dateLabel(firstWeight.date)} → ${dateLabel(lastWeight.date)}`
              : "需要至少两次称重"}
          </div>
        </article>

        <article className="pace-card">
          <div className="pace-metric-head">
            <span>记录次数</span>
            <NotebookPen size={14} />
          </div>
          <div className="pace-metric-val ks-tnum">
            {rangeWeights.length}
            <small>次</small>
          </div>
          <div className="ks-sync-muted" style={{ marginTop: 6 }}>
            {new Set(rangeWeights.map((w) => w.date)).size} 天有称重
          </div>
        </article>

        <article className="pace-card">
          <div className="pace-metric-head">
            <span>当前 BMI</span>
            <Info size={14} />
          </div>
          <div className="pace-metric-val ks-tnum">
            {mask(bmi ? valueText(bmi.bmi, 1) : "—", "••")}
            {bmi && <small>{bmi.category}</small>}
          </div>
          <div className="ks-sync-muted" style={{ marginTop: 6 }}>
            {bmi && dashboard.latestHeightCm
              ? `按身高 ${valueText(dashboard.latestHeightCm, 1)} cm 估算`
              : "缺少身高数据"}
          </div>
        </article>
      </section>

      {/* Weight Trend + Stage Milestones */}
      <div className="pace-two-col">
        <section className="pace-card">
          <div className="pace-card-head">
            <h2 className="pace-card-title">体重趋势</h2>
            <span className="ks-sync-badge">近 {rangeDays} 天</span>
          </div>
          <TrendChart
            days={weightChartDays}
            metric="weight"
            label="体重"
            unit="kg"
            color="green"
            selectedDate={selectedDate}
            isMobile={isMobile}
            privacyMasked={privacyMasked}
            onSelectDate={onSelectDate}
          />
        </section>

        <aside className="pace-card">
          <div className="pace-card-head">
            <h2 className="pace-card-title">阶段里程碑</h2>
            <button
              type="button"
              className="ks-btn"
              style={{ height: 28, fontSize: 11.5, padding: "0 9px" }}
              onClick={onOpenHealthSettings}
            >
              {milestones.goal ? "调整目标" : "设定目标体重"}
            </button>
          </div>

          {milestones.empty ? (
            <div className="pace-empty">同步称重记录后，这里会呈现你的阶段进展。</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {milestones.goal && (
                <div className="pace-goal-box ks-tnum">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: 12.5,
                      marginBottom: 6,
                    }}
                  >
                    <span className="ks-sync-muted">
                      目标 {mask(valueText(milestones.goal.target, 1), "••")} kg
                    </span>
                    <strong style={{ color: "var(--ks-accent-text)" }}>
                      {milestones.goal.reached
                        ? "已达成"
                        : `还差 ${mask(valueText(Math.abs(milestones.goal.remaining), 1), "••")} kg`}
                    </strong>
                  </div>
                  <div className="pace-progress-track" style={{ marginTop: 0 }}>
                    <div
                      className="pace-progress-fill"
                      style={{ width: `${milestones.goal.progress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="pace-milestone-list ks-tnum">
                {milestones.items.map((item) => (
                  <div key={item.label} className="pace-milestone-item">
                    <span>{item.label}</span>
                    <strong>{mask(item.value)}</strong>
                    <small>{mask(item.detail)}</small>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Weight Measurement Records Table */}
      <section className="pace-card">
        <div className="pace-card-head">
          <h2 className="pace-card-title">体重测量记录</h2>
          <span className="ks-sync-badge">{rangeWeights.length} 条</span>
        </div>
        {rangeWeights.length > 0 ? (
          <div className="pace-table-scroll">
            <table className="pace-table ks-tnum">
              <thead>
                <tr>
                  <th>日期</th>
                  <th>时间</th>
                  <th>体重</th>
                  <th>备注</th>
                </tr>
              </thead>
              <tbody>
                {[...rangeWeights].reverse().map((w) => (
                  <tr key={w.id} className={w.date === selectedDate ? "is-selected" : ""}>
                    <td>
                      <button
                        type="button"
                        className="pace-link-btn"
                        onClick={() => onSelectDate(w.date)}
                      >
                        {dateLabel(w.date)}
                      </button>
                    </td>
                    <td className="ks-mono">{fmtClock(w.at)}</td>
                    <td style={{ fontWeight: 700 }}>
                      {mask(valueText(w.kg, 2))} <small className="ks-sync-muted">kg</small>
                    </td>
                    <td className="ks-sync-muted">{w.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="pace-empty">这段时间没有体重记录。</div>
        )}
      </section>

      {/* Long-term Multi-Metric Trend + Insights */}
      <div className="pace-two-col">
        <TrendPanel
          days={periodDays}
          today={dashboard.today}
          rangeDays={rangeDays}
          metric={metric}
          title="长期趋势"
          stepsGoal={dashboard.preferences.stepsGoal}
          selectedDate={selectedDate}
          isMobile={isMobile}
          privacyMasked={privacyMasked}
          onChangeMetric={onChangeMetric}
          onSelectDate={onSelectDate}
        />
        <InsightsPanel
          dashboard={dashboard}
          periodDays={periodDays}
          selectedDate={selectedDate}
          onOpenShare={onOpenShare}
        />
      </div>

      {/* Collapsible Full Daily Table */}
      {dailyRows.length > 0 && (
        <details className="pace-card pace-daily-details">
          <summary className="pace-daily-summary">
            <span className="pace-card-title">每日完整数据（{dailyRows.length} 天）</span>
            <span className="ks-sync-muted" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              展开查看 <ChevronDown size={14} />
            </span>
          </summary>
          <div className="pace-table-scroll" style={{ marginTop: 12 }}>
            <table className="pace-table ks-tnum">
              <thead>
                <tr>
                  <th>日期</th>
                  <th>步数</th>
                  <th>全天距离</th>
                  <th>活跃区间</th>
                  <th>总消耗</th>
                  <th>主睡眠</th>
                  <th>静息心率</th>
                  <th>HRV</th>
                  <th>皮肤温差</th>
                  <th>呼吸率</th>
                  <th>血氧</th>
                </tr>
              </thead>
              <tbody>
                {dailyRows.map((d) => (
                  <tr key={d.date} className={d.date === selectedDate ? "is-selected" : ""}>
                    <td>
                      <button
                        type="button"
                        className="pace-link-btn"
                        onClick={() => onSelectDate(d.date)}
                      >
                        {dateLabel(d.date)}
                        {d.date === dashboard.today && (
                          <span className="ks-sync-badge is-ok" style={{ marginLeft: 5, fontSize: 10 }}>
                            今天
                          </span>
                        )}
                      </button>
                    </td>
                    <td>{mask(valueText(d.steps))}</td>
                    <td>{mask(valid(d.distanceKm) ? `${valueText(d.distanceKm, 2)} km` : "—")}</td>
                    <td>{mask(valid(d.azm) ? `${valueText(d.azm)} 分` : "—")}</td>
                    <td>{mask(valid(d.totalCalories) ? `${valueText(d.totalCalories)} kcal` : "—")}</td>
                    <td>{mask(durationText(d.sleep))}</td>
                    <td>{mask(valid(d.rhr) ? `${valueText(d.rhr)} bpm` : "—")}</td>
                    <td>{mask(valid(d.hrv) ? `${valueText(d.hrv, 1)} ms` : "—")}</td>
                    <td>
                      {mask(
                        valid(d.sleepTempDelta)
                          ? `${d.sleepTempDelta > 0 ? "+" : ""}${valueText(d.sleepTempDelta, 2)}°C`
                          : "—",
                      )}
                    </td>
                    <td>{mask(valueText(d.respiratoryRate, 1))}</td>
                    <td>{mask(valid(d.spo2) ? `${valueText(d.spo2, 1)}%` : "—")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </>
  );
}
