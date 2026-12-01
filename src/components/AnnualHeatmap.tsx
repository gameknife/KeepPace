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
    longestStreak: number;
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
  const palette = theme === "dark" ? DARK_PALETTES[info.color] ?? DARK_PALETTES.green : info.palette;

  const visibleWeeks = isMobile ? grid.weeks.slice(-16) : grid.weeks;
  const weekOffset = grid.weeks.length - visibleWeeks.length;
  const visibleMonths = grid.months
    .map((m) => ({ ...m, weekIndex: m.weekIndex - weekOffset }))
    .filter((m) => m.weekIndex >= 0);

  const cellSize = isMobile ? 13 : 11;
  const gap = isMobile ? 3 : 2.5;
  const step = cellSize + gap;
  const leftPad = 22;
  const topPad = 18;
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
  const defaultReading = `${selectedDate} 周${weekdayShort(selectedDate)} · ${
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

  return (
    <section className="pace-card pace-heatmap-card" aria-label="年度健康热力图">
      <div className="pace-card-head">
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

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <select
            className="ks-input"
            style={{ width: "auto", height: 30, fontSize: 12 }}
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
            className="ks-btn"
            style={{ height: 30, padding: "0 10px", fontSize: 11.5 }}
            onClick={() => onShare(grid.metric, grid.scope)}
          >
            <Share2 size={13} /> 分享
          </button>
        </div>
      </div>

      <div className="pace-heatmap-body">
        <div className="pace-heatmap-scroll">
          <svg
            className="pace-heatmap-svg"
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`${grid.scopeLabel}${info.name}年度热力图`}
            onPointerLeave={() => setHoverReading(null)}
          >
            {visibleMonths.map((m, i) => (
              <text key={`${m.weekIndex}-${i}`} x={leftPad + m.weekIndex * step} y={12} className="pace-chart-axis">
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
                x={leftPad - 7}
                y={topPad + row * step + cellSize - 2}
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
                const reading = `${cell.date} 周${weekdayShort(cell.date)} · ${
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
                    rx={2.5}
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
          </svg>
        </div>

        <aside className="pace-heatmap-aside" aria-label="年度统计摘要">
          <div className="pace-heatmap-hero">
            <span className="ks-sync-muted">
              {grid.scopeLabel} · {isAvgHero ? "日均" : info.totalLabel}
            </span>
            <strong className="ks-tnum">
              {privacyMasked ? "••••" : heroVal}
              <small>{heroUnit}</small>
            </strong>
          </div>
          <div className="pace-heatmap-stats-grid ks-tnum">
            <div>
              <span>日均</span>
              <strong>{privacyMasked ? "••" : valid(stats.average) ? info.formatAvg(stats.average) : "—"}</strong>
            </div>
            <div>
              <span>记录天数</span>
              <strong>{stats.recordedDays} 天</strong>
            </div>
            <div>
              <span>最长连续</span>
              <strong>{stats.longestStreak} 天</strong>
            </div>
            <div>
              <span>单日最高</span>
              <strong title={stats.maxDayLabel}>
                {privacyMasked ? "••" : stats.maxDay ? info.formatValue(stats.maxDay.value) : "—"}
              </strong>
            </div>
          </div>
        </aside>
      </div>

      <div className="pace-heatmap-footer">
        <output className="ks-sync-muted ks-tnum" aria-live="polite">
          {hoverReading ?? defaultReading}
        </output>
        <div className="pace-heatmap-legend" aria-label="颜色深浅图例">
          <span>低</span>
          {palette.map((c, idx) => (
            <i key={idx} style={{ background: c }} title={`等级 ${idx}`} />
          ))}
          <span>高</span>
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
                  onClick={() => onSelectDate(day.date)}
                >
                  <span style={{ fontSize: 10.5, opacity: 0.78 }}>
                    {day.date === dashboard.today ? "今" : weekdayShort(day.date)}
                  </span>
                  <strong className="ks-tnum" style={{ fontSize: isMobile ? 13 : 15 }}>
                    {Number(day.date.slice(8))}
                  </strong>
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
