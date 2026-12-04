import { useMemo } from "react";
import { Activity, Heart, Moon, Plus } from "lucide-react";
import {
  computeBaselines,
  recoveryAssessment,
  sleepContextClues,
  tagCorrelations,
} from "../../public/assistant.js";
import { hasMetricReading } from "../../public/heatmap.js";
import type { HealthDashboard, HealthDay, MetricKey, SleepRecord } from "../types";
import {
  dateLabel,
  durationText,
  fmtClock,
  fmtDateOnly,
  fmtDurationCompact,
  SLEEP_STAGE_META,
  valid,
  valueText,
} from "../utils/format";
import { TrendPanel } from "./TrendChart";

export interface SleepViewProps {
  dashboard: HealthDashboard;
  periodDays: HealthDay[];
  rangeDays: number;
  selectedDate: string;
  selectedDay: HealthDay;
  metric: MetricKey;
  isMobile: boolean;
  privacyMasked: boolean;
  onChangeMetric: (m: MetricKey) => void;
  onSelectDate: (date: string) => void;
  onOpenNoteEditor: (date: string) => void;
}

interface RecoveryResult {
  status: "none" | "steady" | "watch" | "recover";
  label: string;
  summary: string;
  flags: Array<{ key: string; tone: "good" | "warn" | "info"; text: string }>;
}

interface TagCorrItem {
  tag: string;
  icon: string;
  label: string;
  count: number;
  summary: string;
}

interface ClueItem {
  kind: string;
  text: string;
}

export function SleepView({
  dashboard,
  periodDays,
  rangeDays,
  selectedDate,
  selectedDay,
  metric,
  isMobile,
  privacyMasked,
  onChangeMetric,
  onSelectDate,
  onOpenNoteEditor,
}: SleepViewProps) {
  const mask = (v: string, placeholder = "••••") => (privacyMasked ? placeholder : v);

  const baselines = useMemo(
    () =>
      computeBaselines(dashboard.days, selectedDate, dashboard.today) as Record<
        string,
        number | null
      >,
    [dashboard.days, selectedDate, dashboard.today],
  );

  const assessment = useMemo(
    () => recoveryAssessment(selectedDay, baselines) as RecoveryResult,
    [selectedDay, baselines],
  );

  const mainSleep: SleepRecord | undefined = useMemo(() => {
    return dashboard.sleep
      .filter((s) => s.date === selectedDate && s.main)
      .sort((a, b) => (b.minutes ?? -1) - (a.minutes ?? -1))[0];
  }, [dashboard.sleep, selectedDate]);

  const naps = useMemo(
    () => dashboard.sleep.filter((s) => s.date === selectedDate && s.nap),
    [dashboard.sleep, selectedDate],
  );
  const napMins = naps.reduce((sum, s) => sum + (s.minutes ?? 0), 0);

  const clues = useMemo(
    () => sleepContextClues(dashboard, selectedDate) as ClueItem[],
    [dashboard, selectedDate],
  );

  const tagItems = useMemo(
    () => tagCorrelations(dashboard) as TagCorrItem[],
    [dashboard],
  );

  const sleepHistory = useMemo(() => {
    if (!periodDays.length) return [];
    const start = periodDays[0].date;
    const end = periodDays.at(-1)!.date;
    return dashboard.sleep
      .filter((s) => s.date >= start && s.date <= end)
      .sort((a, b) => b.end.localeCompare(a.end));
  }, [dashboard.sleep, periodDays]);

  const sleepVal = hasMetricReading("sleep", selectedDay.sleep) ? (selectedDay.sleep as number) : null;
  const rhrVal = hasMetricReading("rhr", selectedDay.rhr) ? (selectedDay.rhr as number) : null;
  const hrvVal = hasMetricReading("hrv", selectedDay.hrv) ? (selectedDay.hrv as number) : null;
  const rrVal = hasMetricReading("respiratoryRate", selectedDay.respiratoryRate)
    ? (selectedDay.respiratoryRate as number)
    : null;
  const spo2Val = hasMetricReading("spo2", selectedDay.spo2) ? (selectedDay.spo2 as number) : null;

  const sleepDiff =
    sleepVal !== null && valid(baselines.sleep)
      ? Math.round(sleepVal - baselines.sleep)
      : null;
  const rhrDiff =
    rhrVal !== null && valid(baselines.rhr)
      ? Math.round(rhrVal - baselines.rhr)
      : null;
  const hrvDiff =
    hrvVal !== null && valid(baselines.hrv)
      ? Math.round(hrvVal - baselines.hrv)
      : null;

  const hasVitals = [selectedDay.sleepTempDelta, rrVal, spo2Val].some(valid);

  const rrDiff =
    rrVal !== null && valid(baselines.respiratoryRate)
      ? rrVal - baselines.respiratoryRate
      : null;

  const timeline = useMemo(() => {
    if (!mainSleep) return null;
    const startMs = Date.parse(mainSleep.start);
    const endMs = Date.parse(mainSleep.end);
    const span = Math.max(1, endMs - startMs);
    const left = 12;
    const width = isMobile ? 316 : 648;
    const levels: Record<string, number> = { AWAKE: 20, REM: 47, LIGHT: 74, DEEP: 101 };
    const stages = (mainSleep.stages ?? []).filter((s) => levels[s.type] !== undefined);
    return { startMs, endMs, span, left, width, levels, stages };
  }, [mainSleep, isMobile]);

  return (
    <>
      {/* 3 Core Recovery Cards */}
      <section className="pace-three-col">
        <article className="pace-card">
          <div className="pace-metric-head">
            <span>主睡眠</span>
            <Moon size={14} style={{ color: "var(--ks-accent-2)" }} />
          </div>
          <div className="pace-metric-val ks-tnum">
            {mask(fmtDurationCompact(sleepVal), "•• ••")}
          </div>
          <div className="ks-sync-muted" style={{ marginTop: 6 }}>
            {sleepDiff !== null && Math.abs(sleepDiff) >= 10
              ? `比平时${sleepDiff > 0 ? "多" : "少"} ${Math.abs(sleepDiff)} 分钟`
              : sleepVal !== null
              ? `目标 ${durationText(dashboard.preferences.sleepGoal)}`
              : "当天无记录"}
          </div>
        </article>

        <article className="pace-card">
          <div className="pace-metric-head">
            <span>静息心率</span>
            <Heart size={14} style={{ color: "#e07a5f" }} />
          </div>
          <div className="pace-metric-val ks-tnum">
            {mask(valueText(rhrVal), "••")}
            <small>次/分</small>
          </div>
          <div className="ks-sync-muted" style={{ marginTop: 6 }}>
            {rhrDiff !== null
              ? Math.abs(rhrDiff) <= 1
                ? "与平时持平"
                : `比平时${rhrDiff > 0 ? "高" : "低"} ${Math.abs(rhrDiff)}`
              : "—"}
          </div>
        </article>

        <article className="pace-card">
          <div className="pace-metric-head">
            <span>心率变异性 HRV</span>
            <Activity size={14} style={{ color: "#3b82f6" }} />
          </div>
          <div className="pace-metric-val ks-tnum">
            {mask(valueText(hrvVal, 1), "••")}
            <small>毫秒</small>
          </div>
          <div className="ks-sync-muted" style={{ marginTop: 6 }}>
            {hrvDiff !== null
              ? Math.abs(hrvDiff) <= 2
                ? "与平时持平"
                : `比平时${hrvDiff > 0 ? "高" : "低"} ${Math.abs(hrvDiff)} ms`
              : "—"}
          </div>
        </article>
      </section>

      {/* Nightly Vitals & Recovery Baseline */}
      {(hasVitals || assessment.status !== "none") && (
        <section className="pace-card" aria-label="夜间生理与恢复基线">
          <div className="pace-card-head">
            <div>
              <h2 className="pace-card-title">夜间生理与恢复基线</h2>
              <div className="ks-sync-muted">
                {assessment.summary || "基于最近 30 天个人基线对照，仅作日常参考。"}
              </div>
            </div>
            <span className={`pace-status-pill is-${assessment.status}`}>{assessment.label}</span>
          </div>

          {hasVitals && (
            <div className="pace-three-stats ks-tnum" style={{ marginTop: 4 }}>
              <div className="pace-mini-stat">
                <span>皮肤温差</span>
                <strong>
                  {mask(
                    valid(selectedDay.sleepTempDelta)
                      ? `${selectedDay.sleepTempDelta > 0 ? "+" : ""}${valueText(
                          selectedDay.sleepTempDelta,
                          2,
                        )} °C`
                      : "—",
                  )}
                </strong>
                <small>
                  {valid(selectedDay.sleepTemp) && valid(selectedDay.sleepTempBaseline)
                    ? `夜间 ${valueText(selectedDay.sleepTemp, 1)}°C · 基线 ${valueText(
                        selectedDay.sleepTempBaseline,
                        1,
                      )}°C`
                    : "相对 30 天基线"}
                </small>
              </div>
              <div className="pace-mini-stat">
                <span>呼吸频率</span>
                <strong>
                  {mask(
                    rrVal !== null
                      ? `${valueText(rrVal, 1)} 次/分`
                      : "—",
                  )}
                </strong>
                <small>
                  {rrDiff !== null
                    ? Math.abs(rrDiff) < 0.3
                      ? "与平时持平"
                      : `较平时 ${rrDiff > 0 ? "+" : ""}${valueText(rrDiff, 1)}`
                    : "夜间睡眠均速"}
                </small>
              </div>
              <div className="pace-mini-stat">
                <span>夜间血氧 SpO2</span>
                <strong>
                  {mask(spo2Val !== null ? `${valueText(spo2Val, 1)} %` : "—")}
                </strong>
                <small>
                  {valid(selectedDay.spo2Min) && valid(selectedDay.spo2Max)
                    ? `范围 ${valueText(selectedDay.spo2Min, 1)}% – ${valueText(
                        selectedDay.spo2Max,
                        0,
                      )}%`
                    : "夜间血氧均值"}
                </small>
              </div>
            </div>
          )}

          {assessment.flags.length > 0 && (
            <div className="pace-flag-row">
              {assessment.flags.map((f) => (
                <span key={f.key} className={`pace-vital-flag is-${f.tone}`}>
                  {f.text}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Sleep Stages Timeline + Sleep Context Clues */}
      <div className="pace-two-col">
        <section className="pace-card">
          <div className="pace-card-head">
            <div>
              <h2 className="pace-card-title">睡眠分期</h2>
              {mainSleep && (
                <div className="ks-sync-muted ks-mono">
                  {fmtClock(mainSleep.start)} 入睡 · {fmtClock(mainSleep.end)} 醒来
                </div>
              )}
            </div>
            {napMins > 0 && <span className="ks-sync-badge">另小睡 {napMins} 分钟</span>}
          </div>

          {!mainSleep || !timeline ? (
            <div className="pace-empty">这一天没有主睡眠记录。</div>
          ) : (
            <>
              {timeline.stages.length > 0 ? (
                <div style={{ overflowX: "auto" }}>
                  <svg
                    viewBox={`0 0 ${timeline.width + 28} 146`}
                    style={{ width: "100%", height: "auto", display: "block" }}
                    aria-label="睡眠分期时间线"
                  >
                    {Object.entries(timeline.levels).map(([k, level]) => (
                      <line
                        key={k}
                        x1={timeline.left}
                        x2={timeline.left + timeline.width}
                        y1={level + 8}
                        y2={level + 8}
                        className="pace-chart-gridline"
                      />
                    ))}
                    {timeline.stages.map((st, idx) => {
                      const x =
                        timeline.left +
                        ((Date.parse(st.start) - timeline.startMs) / timeline.span) *
                          timeline.width;
                      const w =
                        ((Date.parse(st.end) - Date.parse(st.start)) / timeline.span) *
                        timeline.width;
                      const prev = timeline.stages[idx - 1];
                      const meta =
                        SLEEP_STAGE_META[st.type as keyof typeof SLEEP_STAGE_META] ?? {
                          name: st.type,
                          color: "#8876be",
                        };
                      return (
                        <g key={`${st.start}-${idx}`}>
                          {prev && (
                            <line
                              x1={x}
                              x2={x}
                              y1={timeline.levels[prev.type] + 8}
                              y2={timeline.levels[st.type] + 8}
                              stroke="var(--ks-border-strong)"
                              strokeWidth="1.4"
                            />
                          )}
                          <rect
                            x={x}
                            y={timeline.levels[st.type]}
                            width={Math.max(1.2, w)}
                            height={16}
                            rx={3}
                            fill={meta.color}
                          >
                            <title>
                              {meta.name} {fmtClock(st.start)}–{fmtClock(st.end)}
                            </title>
                          </rect>
                        </g>
                      );
                    })}
                    {(mainSleep.shortAwakenings ?? []).map((seg, idx) => (
                      <line
                        key={idx}
                        x1={
                          timeline.left +
                          ((Date.parse(seg.start) - timeline.startMs) / timeline.span) *
                            timeline.width
                        }
                        x2={
                          timeline.left +
                          ((Date.parse(seg.end) - timeline.startMs) / timeline.span) *
                            timeline.width
                        }
                        y1={7}
                        y2={7}
                        stroke="#d9a96c"
                        strokeWidth="3"
                      >
                        <title>
                          短暂清醒 {fmtClock(seg.start)}–{fmtClock(seg.end)}
                        </title>
                      </line>
                    ))}
                    <text x={timeline.left} y={140} className="pace-chart-axis">
                      {fmtClock(mainSleep.start)}
                    </text>
                    <text
                      x={timeline.left + timeline.width / 2}
                      y={140}
                      textAnchor="middle"
                      className="pace-chart-axis"
                    >
                      {fmtClock(new Date((timeline.startMs + timeline.endMs) / 2).toISOString())}
                    </text>
                    <text
                      x={timeline.left + timeline.width}
                      y={140}
                      textAnchor="end"
                      className="pace-chart-axis"
                    >
                      {fmtClock(mainSleep.end)}
                    </text>
                  </svg>
                </div>
              ) : (
                (() => {
                  const s = mainSleep.summary ?? {};
                  const total = Math.max(
                    1,
                    (["DEEP", "LIGHT", "REM", "AWAKE"] as const).reduce(
                      (acc, k) => acc + (s[k] ?? 0),
                      0,
                    ),
                  );
                  return (
                    <div className="pace-sleep-bar" style={{ marginBottom: 14 }}>
                      {(["DEEP", "LIGHT", "REM", "AWAKE"] as const).map((k) => {
                        const mins = s[k] ?? 0;
                        if (!mins) return null;
                        return (
                          <div
                            key={k}
                            style={{
                              width: `${(mins / total) * 100}%`,
                              background: SLEEP_STAGE_META[k].color,
                            }}
                            title={`${SLEEP_STAGE_META[k].name} ${mins} 分钟`}
                          />
                        );
                      })}
                    </div>
                  );
                })()
              )}

              <div className="pace-stage-legend ks-tnum">
                {(["DEEP", "LIGHT", "REM", "AWAKE"] as const).map((k) => {
                  const val = mainSleep.summary?.[k];
                  return (
                    <div key={k} className="pace-stage-chip">
                      <span>
                        <i style={{ background: SLEEP_STAGE_META[k].color }} />
                        {SLEEP_STAGE_META[k].name}
                      </span>
                      <strong>
                        {mask(valid(val) ? String(Math.round(val)) : "—", "••")}
                        <small>分</small>
                      </strong>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        <aside className="pace-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="pace-card-head" style={{ marginBottom: 0 }}>
            <h2 className="pace-card-title">这一晚与生活线索</h2>
            <button
              type="button"
              className="ks-btn"
              style={{ height: 28, fontSize: 11.5, padding: "0 9px" }}
              onClick={() => onOpenNoteEditor(selectedDate)}
            >
              <Plus size={12} /> 补充标签
            </button>
          </div>

          {mainSleep ? (
            <dl className="pace-kv-list ks-tnum">
              <div>
                <dt>在床时长</dt>
                <dd>{mask(durationText(mainSleep.inBed))}</dd>
              </div>
              <div>
                <dt>实际睡眠</dt>
                <dd>{mask(durationText(mainSleep.minutes))}</dd>
              </div>
              <div>
                <dt>清醒时间</dt>
                <dd>{mask(`${valueText(mainSleep.awake)} 分钟`)}</dd>
              </div>
              <div>
                <dt>短暂清醒</dt>
                <dd>{(mainSleep.shortAwakenings ?? []).length} 次</dd>
              </div>
              <div>
                <dt>睡眠目标</dt>
                <dd>{durationText(dashboard.preferences.sleepGoal)}</dd>
              </div>
              {spo2Val !== null && (
                <div>
                  <dt>夜间血氧</dt>
                  <dd>{mask(`${valueText(spo2Val, 1)}%`)}</dd>
                </div>
              )}
              {rrVal !== null && (
                <div>
                  <dt>呼吸频率</dt>
                  <dd>{mask(`${valueText(rrVal, 1)} 次/分`)}</dd>
                </div>
              )}
              {valid(selectedDay.sleepTempDelta) && (
                <div>
                  <dt>皮肤温差</dt>
                  <dd>
                    {mask(
                      `${selectedDay.sleepTempDelta > 0 ? "+" : ""}${valueText(
                        selectedDay.sleepTempDelta,
                        2,
                      )}°C`,
                    )}
                  </dd>
                </div>
              )}
            </dl>
          ) : (
            <div className="pace-empty">暂无睡眠详情</div>
          )}

          <div>
            <div className="ks-sync-muted" style={{ marginBottom: 8, fontWeight: 600 }}>
              前后关联
            </div>
            {clues.length > 0 ? (
              <div className="pace-tag-row">
                {clues.map((clue, idx) => (
                  <span key={idx} className={`pace-clue-chip is-${clue.kind}`}>
                    {clue.text}
                  </span>
                ))}
              </div>
            ) : (
              <div className="ks-sync-muted">前一天暂无运动或生活标记</div>
            )}
          </div>
        </aside>
      </div>

      {/* Sleep / RHR / HRV Trend Chart */}
      <TrendPanel
        days={periodDays}
        today={dashboard.today}
        rangeDays={rangeDays}
        metric={metric}
        allowedMetrics={["sleep", "rhr", "hrv"]}
        title="睡眠与恢复趋势"
        stepsGoal={dashboard.preferences.stepsGoal}
        selectedDate={selectedDate}
        isMobile={isMobile}
        privacyMasked={privacyMasked}
        onChangeMetric={onChangeMetric}
        onSelectDate={onSelectDate}
      />

      {/* Lifestyle Tag Correlations */}
      {tagItems.length > 0 && (
        <section className="pace-card" aria-label="生活标签与生理对照">
          <div className="pace-card-head">
            <div>
              <h2 className="pace-card-title">生活标签与生理对照</h2>
              <div className="ks-sync-muted">
                对比带标签日期与其余日期的均值差异（仅展示至少 2 天记录的标签）
              </div>
            </div>
          </div>
          <div className="pace-tag-insights-grid">
            {tagItems.map((item) => (
              <div key={item.tag} className="pace-tag-insight-item">
                <div className="pace-tag-insight-head">
                  <span>
                    {item.icon} {item.label}
                  </span>
                  <small>{item.count} 天</small>
                </div>
                <p>{item.summary}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sleep History Table */}
      {sleepHistory.length > 0 && (
        <section className="pace-card">
          <div className="pace-card-head">
            <h2 className="pace-card-title">近期睡眠记录</h2>
            <span className="ks-sync-badge">{sleepHistory.length} 条</span>
          </div>
          <div className="pace-table-scroll">
            <table className="pace-table ks-tnum">
              <thead>
                <tr>
                  <th>日期</th>
                  <th>类型</th>
                  <th>入睡</th>
                  <th>醒来</th>
                  <th>实际睡眠</th>
                </tr>
              </thead>
              <tbody>
                {sleepHistory.map((s) => (
                  <tr key={s.id} className={s.date === selectedDate ? "is-selected" : ""}>
                    <td>
                      <button
                        type="button"
                        className="pace-link-btn"
                        onClick={() => onSelectDate(s.date)}
                      >
                        {dateLabel(s.date)}
                      </button>
                    </td>
                    <td>
                      <span className={`ks-sync-badge ${s.main ? "is-ok" : ""}`}>
                        {s.main ? "主睡眠" : s.nap ? "小睡" : "睡眠"}
                      </span>
                    </td>
                    <td>
                      {dateLabel(fmtDateOnly(s.start))} {fmtClock(s.start)}
                    </td>
                    <td>{fmtClock(s.end)}</td>
                    <td style={{ fontWeight: 650 }}>{mask(durationText(s.minutes))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
