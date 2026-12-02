import { Clock3, RefreshCw } from "lucide-react";
import { computeSleepDip } from "../../public/assistant.js";
import type { HealthDay, IntradayData, SleepRecord } from "../types";
import { dateLabel, durationText, fmtClock, valid, valueText } from "../utils/format";

export interface IntradayPanelProps {
  date: string;
  today: string;
  day: HealthDay;
  mainSleep?: SleepRecord;
  data?: IntradayData;
  loading: boolean;
  error?: string;
  privacyMasked?: boolean;
  onLoad: (refresh: boolean) => void;
}

export function IntradayPanel({
  date,
  today,
  day,
  mainSleep,
  data,
  loading,
  error,
  privacyMasked = false,
  onLoad,
}: IntradayPanelProps) {
  const titlePrefix = date === today ? "今日" : dateLabel(date);

  if (!data) {
    return (
      <section className="pace-card pace-rhythm-card" aria-label="24 小时日内节律与久坐">
        <div className="pace-card-head" style={{ marginBottom: error ? 8 : 0 }}>
          <div className="pace-rhythm-intro">
            <span className="pace-rhythm-icon" aria-hidden="true">
              <Clock3 size={18} />
            </span>
            <div style={{ minWidth: 0 }}>
              <h2 className="pace-card-title pace-title-sm">{titlePrefix} 24 小时节律与久坐</h2>
              <p>按需读取小时级步数、心率波动、久坐时段与夜间心率下探，并缓存在本机。</p>
            </div>
          </div>
          <button
            type="button"
            className="ks-btn"
            disabled={loading}
            onClick={() => onLoad(false)}
          >
            <RefreshCw size={13} className={loading ? "ks-spin" : ""} />
            {loading ? "读取中…" : "查看 24 小时节律"}
          </button>
        </div>
        {error && <div style={{ fontSize: 12, color: "var(--ks-warn-text)" }}>{error}</div>}
      </section>
    );
  }

  const hours = data.hours ?? [];
  const maxSteps = Math.max(500, ...hours.map((h) => h.steps ?? 0));
  const hrVals = hours.flatMap((h) => [h.hrMin, h.hrAvg, h.hrMax]).filter(valid);
  const hrMin = hrVals.length ? Math.max(35, Math.floor((Math.min(...hrVals) - 5) / 5) * 5) : 50;
  const hrMax = hrVals.length ? Math.ceil((Math.max(...hrVals) + 5) / 5) * 5 : 120;

  const W = 720;
  const H = 176;
  const padL = 32;
  const padR = 36;
  const padT = 16;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const colW = plotW / 24;
  const hrY = (v: number) => padT + (1 - (v - hrMin) / Math.max(1, hrMax - hrMin)) * plotH;

  const hrPts = hours.map((h, i) =>
    valid(h.hrAvg) ? { cx: padL + i * colW + colW / 2, cy: hrY(h.hrAvg), h } : null,
  );
  const hrSegments: Array<Array<{ cx: number; cy: number }>> = [];
  let cur: Array<{ cx: number; cy: number }> = [];
  for (const pt of hrPts) {
    if (!pt) {
      if (cur.length) hrSegments.push(cur);
      cur = [];
    } else {
      cur.push({ cx: pt.cx, cy: pt.cy });
    }
  }
  if (cur.length) hrSegments.push(cur);

  const longestSeg = (data.sedentary ?? []).reduce<{ start: string; end: string; minutes: number } | null>(
    (best, item) => (!best || item.minutes > best.minutes ? item : best),
    null,
  );
  const dip = computeSleepDip(data, mainSleep, day.rhr) as
    | { sleepAvg: number; awakeAvg: number | null; belowRefPercent: number | null; dipPercent: number | null }
    | null;

  return (
    <section className="pace-card" aria-label="24 小时日内节律与久坐">
      <div className="pace-card-head">
        <div className="pace-rhythm-intro">
          <span className="pace-rhythm-icon" aria-hidden="true">
            <Clock3 size={18} />
          </span>
          <div style={{ minWidth: 0 }}>
            <h2 className="pace-card-title pace-title-sm">{titlePrefix} 24 小时节律与久坐</h2>
            <p>浅绿柱为每小时步数，赭线为每小时平均心率。</p>
          </div>
        </div>
        <button
          type="button"
          className="ks-btn"
          style={{ height: 30, fontSize: 11.5 }}
          disabled={loading}
          onClick={() => onLoad(true)}
        >
          <RefreshCw size={13} className={loading ? "ks-spin" : ""} />
          {loading ? "更新中…" : "刷新"}
        </button>
      </div>

      <div style={{ overflowX: "auto" }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ width: "100%", minWidth: 460, height: "auto", display: "block" }}
          role="img"
          aria-label="24 小时步数与心率分布"
        >
          <line x1={padL} x2={W - padR} y1={padT + plotH} y2={padT + plotH} className="pace-chart-gridline" />
          <line
            x1={padL}
            x2={W - padR}
            y1={padT + plotH / 2}
            y2={padT + plotH / 2}
            className="pace-chart-gridline"
          />

          {hours.map((h, i) => {
            const x = padL + i * colW + 4;
            const w = Math.max(4, colW - 8);
            const barH = valid(h.steps) ? Math.round((h.steps / maxSteps) * plotH) : 0;
            const yPos = padT + plotH - barH;
            const tip = `${String(h.hour).padStart(2, "0")}:00 · ${
              valid(h.steps) ? `${valueText(h.steps)} 步` : "无步数"
            }${valid(h.hrAvg) ? ` · 心率 ${valueText(h.hrAvg, 0)} (${h.hrMin ?? "—"}–${h.hrMax ?? "—"})` : ""}`;
            return (
              <rect
                key={h.hour}
                x={x}
                y={yPos}
                width={w}
                height={barH}
                rx={3}
                fill="var(--pace-metric-steps)"
                opacity={0.34}
              >
                <title>{privacyMasked ? "已隐藏" : tip}</title>
              </rect>
            );
          })}

          {hrSegments.map((seg, idx) =>
            seg.length > 1 ? (
              <polyline
                key={idx}
                points={seg.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(" ")}
                fill="none"
                stroke="var(--pace-metric-rhr)"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : (
              <circle key={idx} cx={seg[0].cx} cy={seg[0].cy} r="2.6" fill="var(--pace-metric-rhr)" />
            ),
          )}

          {hrPts.map(
            (pt) =>
              pt && (
                <circle key={pt.h.hour} cx={pt.cx} cy={pt.cy} r="2.4" fill="var(--pace-metric-rhr)">
                  <title>
                    {privacyMasked
                      ? "已隐藏"
                      : `${String(pt.h.hour).padStart(2, "0")}:00 · 心率均 ${valueText(pt.h.hrAvg, 1)} (${
                          pt.h.hrMin ?? "—"
                        }–${pt.h.hrMax ?? "—"} 次/分)`}
                  </title>
                </circle>
              ),
          )}

          {[0, 4, 8, 12, 16, 20, 23].map((h) => (
            <text
              key={h}
              x={padL + h * colW + colW / 2}
              y={H - 6}
              textAnchor="middle"
              className="pace-chart-axis"
            >
              {String(h).padStart(2, "0")}:00
            </text>
          ))}

          {[hrMin, Math.round((hrMin + hrMax) / 2), hrMax].map((v) => (
            <text key={v} x={W - padR + 6} y={hrY(v) + 4} className="pace-chart-axis">
              {privacyMasked ? "••" : v}
            </text>
          ))}
        </svg>
      </div>

      <div className="pace-three-stats ks-tnum">
        <div className="pace-mini-stat">
          <span>总久坐时长</span>
          <strong>
            {privacyMasked
              ? "••"
              : data.totalSedentaryMinutes
              ? durationText(data.totalSedentaryMinutes)
              : "—"}
          </strong>
          <small>{data.sedentary?.length ? `共 ${data.sedentary.length} 段` : "无久坐记录"}</small>
        </div>
        <div className="pace-mini-stat">
          <span>最长连续久坐</span>
          <strong>
            {privacyMasked
              ? "••"
              : data.longestSedentaryMinutes
              ? `${data.longestSedentaryMinutes} 分钟`
              : "—"}
          </strong>
          <small>{longestSeg ? `${fmtClock(longestSeg.start)}–${fmtClock(longestSeg.end)}` : "—"}</small>
        </div>
        <div className="pace-mini-stat">
          <span>夜间心率下探</span>
          <strong>
            {privacyMasked
              ? "••"
              : dip && valid(dip.dipPercent)
              ? `${dip.dipPercent > 0 ? "-" : "+"}${Math.abs(dip.dipPercent)}%`
              : "—"}
          </strong>
          <small>
            {dip
              ? `睡时均 ${dip.sleepAvg}${
                  valid(dip.belowRefPercent) ? ` · ${dip.belowRefPercent}% 低于静息` : ""
                }`
              : "需同日主睡眠与心率"}
          </small>
        </div>
      </div>
    </section>
  );
}
