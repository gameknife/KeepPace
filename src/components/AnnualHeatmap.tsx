import { useMemo, useState } from "react";
import { ArrowRight, Share2 } from "lucide-react";
import type { ResolvedTheme } from "@keep-suite/tokens";
import {
  availableHeatmapYears,
  buildHeatmapGrid,
  HEATMAP_METRIC_KEYS,
  HEATMAP_METRICS,
} from "../../public/heatmap.js";
import type { HealthDashboard, HealthDay } from "../types";
import { shiftDate, valid, valueText, weekdayShort } from "../utils/format";

const DARK_PALETTES: Record<string, string[]> = {
  green: ["rgba(173,214,184,0.08)", "rgba(121,184,134,0.25)", "rgba(121,184,134,0.48)", "rgba(121,184,134,0.74)", "#9ed4a9"],
  blue: ["rgba(148,163,184,0.09)", "rgba(56,189,248,0.22)", "rgba(56,189,248,0.44)", "rgba(56,189,248,0.72)", "#7dd3fc"],
  orange: ["rgba(245,208,150,0.08)", "rgba(224,122,95,0.24)", "rgba(224,122,95,0.48)", "rgba(224,122,95,0.74)", "#f4a261"],
  purple: ["rgba(196,181,253,0.08)", "rgba(167,139,250,0.24)", "rgba(167,139,250,0.48)", "rgba(167,139,250,0.74)", "#c4b5fd"],
};

const HEATMAP_TITLES: Record<string, string> = {
  steps: "年度步履",
  distance: "年度足迹",
  calories: "年度消耗",
  azm: "年度活跃",
  sleep: "年度睡眠",
};

const readingDate = (date: string) =>
  `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日 周${weekdayShort(date)}`;

/** "9,551 步" → ["9,551", "步"]; anything else stays whole. */
function splitUnit(text: string): [string, string] {
  const m = /^([\d,.]+)\s+(\S+)$/.exec(text);
  return m ? [m[1], m[2]] : [text, ""];
}

export interface AnnualHeatmapProps {
  dashboard: HealthDashboard;
  metric: string;
  scope: string;
  selectedDate: string;
  theme: ResolvedTheme;
  isMobile: boolean;
  privacyMasked?: boolean;
  showQuickStrip?: boolean;
  onChangeMetric: (m: string) => void;
  onChangeScope: (s: string) => void;
  onSelectDate: (date: string) => void;
  onShare: (metric: string, scope: string) => void;
}

interface HeatmapCell {
  date: string;
  dow: number;
  inRange: boolean;
  value: number | null;
  level: number;
  isToday: boolean;
}

interface HeatmapGridResult {
  metric: string;
  info: {
    key: string;
    name: string;
    shortName: string;
    color: string;
    totalLabel: string;
    trackStreak?: boolean;
    palette: string[];
    formatValue: (v: number) => string;
    formatTotal: (v: number) => { number: string; unit: string };
    formatAvg: (v: number) => string;
  };
  scope: string;
  scopeLabel: string;
  startDate: string;
  endDate: string;
  weeks: HeatmapCell[][];
  months: Array<{ weekIndex: number; label: string }>;
  stats: {
    recordedDays: number;
    activeDays: number;
    total: number;
    average: number | null;
    maxDay: { date: string; value: number } | null;
    maxDayLabel: string;
    longestStreak: number | null;
  };
}

function buildQuickDays(days: HealthDay[], selected: string, today: string, count: number): HealthDay[] {
  const latest = days.at(-1)?.date ?? today;
  const byDate = new Map(days.map((d) => [d.date, d]));
  const latestWindowStart = shiftDate(latest, -(count - 1));
  let start = latestWindowStart;
  if (selected < latestWindowStart) {
    start = shiftDate(selected, -Math.floor(count / 2));
  } else if (selected > latest) {
    start = shiftDate(selected, -(count - 1));
  }
  return Array.from({ length: count }, (_, i) => {
    const date = shiftDate(start, i);
    return byDate.get(date) ?? { date };
  });
}

export function AnnualHeatmap({
  dashboard,
  metric,
  scope,
  selectedDate,
  theme,
  isMobile,
  privacyMasked = false,
  showQuickStrip = true,
  onChangeMetric,
  onChangeScope,
  onSelectDate,
  onShare,
}: AnnualHeatmapProps) {
  const grid = useMemo(
    () => buildHeatmapGrid(dashboard, metric, scope) as unknown as HeatmapGridResult,
    [dashboard, metric, scope],
  );
  const years = useMemo(() => availableHeatmapYears(dashboard) as number[], [dashboard]);
  const [hoverReading, setHoverReading] = useState<string | null>(null);

  const { info, stats } = grid;
  const basePalette = theme === "dark" ? DARK_PALETTES[info.color] ?? DARK_PALETTES.green : info.palette;
  // The paper palette re-tunes each colour family through --pace-heat-*; other palettes fall back.
  const palette = basePalette.map((c, i) => `var(--pace-heat-${info.color}-${i}, ${c})`);

  const visibleWeeks = isMobile ? grid.weeks.slice(-16) : grid.weeks;
  const weekOffset = grid.weeks.length - visibleWeeks.length;
  const visibleMonths = grid.months
    .map((m) => ({ ...m, weekIndex: m.weekIndex - weekOffset }))
    .filter((m) => m.weekIndex >= 0);

  const cellSize = isMobile ? 13 : 15;
  const gap = 3;
  const step = cellSize + gap;
  const leftPad = 26;
  const topPad = 22;
  const width = leftPad + visibleWeeks.length * step + 4;
  const height = topPad + 7 * step + 2;

  const latest = dashboard.days.at(-1)?.date ?? dashboard.today;
  const isPastDay = selectedDate !== latest;
  const quickDays = useMemo(
    () => buildQuickDays(dashboard.days, selectedDate, dashboard.today, isMobile ? 6 : 7),
    [dashboard.days, selectedDate, dashboard.today, isMobile],
  );

  const selectedCell = grid.weeks
    .flat()
    .find((c) => c.inRange && c.date === selectedDate);
  const defaultReading = `${readingDate(selectedDate)} · ${
    privacyMasked
      ? "••••"
      : selectedCell?.value !== null && selectedCell?.value !== undefined
      ? info.formatValue(selectedCell.value)
      : "无记录"
  }`;

  const isAvgHero = grid.metric === "sleep";
  const heroTotal = info.formatTotal(stats.total);
  const heroVal = isAvgHero
    ? valid(stats.average)
      ? valueText(stats.average / 60, 1)
      : "—"
    : heroTotal.number;
  const heroUnit = isAvgHero ? "小时" : heroTotal.unit;
  const selectedPos = (() => {
    for (let col = 0; col < visibleWeeks.length; col++) {
      const row = visibleWeeks[col].findIndex((c) => c.inRange && c.date === selectedDate);
      if (row >= 0) return { col, row };
    }
    return null;
  })();
  const statItems: Array<{ label: string; value: [string, string]; title?: string }> = [
    {
      label: "日均",
      value: privacyMasked ? ["••", ""] : valid(stats.average) ? splitUnit(info.formatAvg(stats.average)) : ["—", ""],
      title: stats.recordedDays ? `仅统计有记录的 ${stats.recordedDays} 天` : undefined,
    },
    { label: "记录天数", value: [String(stats.recordedDays), "天"] },
    ...(stats.longestStreak !== null
      ? [{ label: "最长连续", value: [String(stats.longestStreak), "天"] as [string, string] }]
      : []),
    {
      label: "单日最高",
      value: privacyMasked ? ["••", ""] : stats.maxDay ? splitUnit(info.formatValue(stats.maxDay.value)) : ["—", ""],
      title: stats.maxDayLabel,
    },
  ];

  return (
    <section className="pace-card pace-heatmap-card" aria-label="年度健康热力图">
      <div className="pace-card-head pace-heatmap-head">
        <div className="pace-heatmap-titles">
          <h2 className="pace-card-title">{HEATMAP_TITLES[grid.metric] ?? "年度热力"}</h2>
          <output className="pace-heatmap-reading ks-tnum" aria-live="polite">
            {hoverReading ?? defaultReading}
          </output>
        </div>

        <div className="pace-heatmap-tools">
          <div className="ks-seg" role="group" aria-label="热力图指标" style={{ flexWrap: "wrap" }}>
            {(HEATMAP_METRIC_KEYS as string[]).map((k) => {
              const meta = (HEATMAP_METRICS as Record<string, { shortName: string }>)[k];
              return (
                <button
                  key={k}
                  type="button"
                  className={`ks-seg-btn ${grid.metric === k ? "is-active" : ""}`}
                  onClick={() => onChangeMetric(k)}
                >
                  {meta.shortName}
                </button>
              );
            })}
          </div>
          <select
            className="ks-input pace-heatmap-scope"
            aria-label="热力图年份"
            value={grid.scope}
            onChange={(e) => onChangeScope(e.target.value)}
          >
            <option value="rolling">近一年</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>
                {y} 年
              </option>
            ))}
          </select>
          <button
            type="button"
            className="ks-btn pace-icon-btn"
            aria-label="分享热力图"
            title="分享热力图"
            onClick={() => onShare(grid.metric, grid.scope)}
          >
            <Share2 size={15} />
          </button>
        </div>
      </div>

      <div className="pace-heatmap-body">
        <div className="pace-heatmap-scroll">
          <svg
            className="pace-heatmap-svg"
            viewBox={`0 0 ${width} ${height}`}
            style={isMobile ? undefined : { maxWidth: width }}
            role="img"
            aria-label={`${grid.scopeLabel}${info.name}年度热力图`}
            onPointerLeave={() => setHoverReading(null)}
          >
            {visibleMonths.map((m, i) => (
              <text key={`${m.weekIndex}-${i}`} x={leftPad + m.weekIndex * step} y={13} className="pace-chart-axis">
                {m.label}
              </text>
            ))}
            {(
              [
                [0, "一"],
                [2, "三"],
                [4, "五"],
              ] as const
            ).map(([row, label]) => (
              <text
                key={row}
                x={leftPad - 8}
                y={topPad + row * step + cellSize - 3}
                textAnchor="end"
                className="pace-chart-axis"
              >
                {label}
              </text>
            ))}
            {visibleWeeks.map((week, col) =>
              week.map((cell, row) => {
                if (!cell.inRange) return null;
                const fill = palette[cell.level] ?? palette[0];
                const reading = `${readingDate(cell.date)} · ${
                  privacyMasked ? "••••" : cell.value !== null ? info.formatValue(cell.value) : "无记录"
                }`;
                const isSelected = cell.date === selectedDate;
                return (
                  <rect
                    key={cell.date}
                    className={`pace-heat-rect ${isSelected ? "is-selected" : ""} ${cell.isToday ? "is-today" : ""}`}
                    x={leftPad + col * step}
                    y={topPad + row * step}
                    width={cellSize}
                    height={cellSize}
                    rx={3}
                    fill={fill}
                    tabIndex={0}
                    role="button"
                    aria-label={reading}
                    onPointerEnter={() => setHoverReading(reading)}
                    onFocus={() => setHoverReading(reading)}
                    onClick={() => onSelectDate(cell.date)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectDate(cell.date);
                      }
                    }}
                  >
                    <title>{reading}</title>
                  </rect>
                );
              }),
            )}
            {selectedPos && (
              <rect
                className="pace-heat-ring"
                x={leftPad + selectedPos.col * step - 2.5}
                y={topPad + selectedPos.row * step - 2.5}
                width={cellSize + 5}
                height={cellSize + 5}
                rx={4.5}
                pointerEvents="none"
              />
            )}
          </svg>
        </div>
      </div>

      <div className="pace-heatmap-summary">
        <div className="pace-heatmap-stats ks-tnum" aria-label="年度统计摘要">
          <div className="pace-heatmap-hero">
            <span>
              {grid.scopeLabel} · {isAvgHero ? "日均" : info.totalLabel}
            </span>
            <strong>
              {privacyMasked ? "••••" : heroVal}
              <small>{heroUnit}</small>
            </strong>
          </div>
          {statItems.map((item) => (
            <div key={item.label} className="pace-heatmap-stat" title={item.title}>
              <span>{item.label}</span>
              <strong>
                {item.value[0]}
                {item.value[1] && <small>{item.value[1]}</small>}
              </strong>
            </div>
          ))}
        </div>
        <div className="pace-heatmap-legend" aria-label="颜色深浅图例">
          <span>少</span>
          {palette.map((c, idx) => (
            <i key={idx} style={{ background: c }} title={`等级 ${idx}`} />
          ))}
          <span>多</span>
        </div>
      </div>

      {showQuickStrip && (
        <div className="pace-heatmap-strip">
          <div className={isMobile ? "pace-mobile-days" : "pace-day-strip"} style={{ flex: 1 }}>
            {quickDays.map((day) => {
              const active = day.date === selectedDate;
              const hasData = valid(day.steps) || valid(day.sleep);
              return (
                <button
                  key={day.date}
                  type="button"
                  className={`pace-day-pill ${active ? "is-active" : ""}`}
                  aria-pressed={active}
                  aria-label={readingDate(day.date)}
                  onClick={() => onSelectDate(day.date)}
                >
                  <span className="pace-day-label">
                    {day.date === dashboard.today
                      ? "今天"
                      : isMobile
                      ? weekdayShort(day.date)
                      : `周${weekdayShort(day.date)}`}
                  </span>
                  <strong className="pace-day-num ks-tnum">{Number(day.date.slice(8))}</strong>
                  <span className={`pace-day-dot ${hasData ? "has-data" : ""}`} />
                </button>
              );
            })}
          </div>
          {isPastDay && (
            <button
              type="button"
              className="ks-btn"
              style={{ flexShrink: 0, height: 32, fontSize: 11.5 }}
              onClick={() => onSelectDate(latest)}
            >
              回到最新 <ArrowRight size={13} />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
