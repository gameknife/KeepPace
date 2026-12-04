import { useId, useMemo, useRef, useState } from "react";
import { Activity, Footprints, Heart, Moon } from "lucide-react";
import { hasMetricReading } from "../../public/heatmap.js";
import {
  buildTrendSeries,
  evaluateCurveY,
  interpolateSeriesAt,
  trendPaths,
} from "../../public/trend-image.js";
import type { HealthDay, MetricKey } from "../types";
import {
  average,
  durationText,
  METRIC_INFO,
  valid,
  valueText,
} from "../utils/format";

const COLOR_MAP: Record<string, string> = {
  green: "var(--pace-metric-steps)",
  purple: "var(--pace-metric-sleep)",
  orange: "var(--pace-metric-rhr)",
  blue: "var(--pace-metric-hrv)",
};

/** Full-width, hairline sparkline drawn as a soft curve (missing interior days are interpolated). */
export function Sparkline({
  values,
  metric,
  color = "var(--ks-accent)",
}: {
  values: Array<number | null | undefined>;
  metric?: MetricKey | "weight";
  color?: string;
}) {
  const measured = values.flatMap((v, i) =>
    (metric ? hasMetricReading(metric, v) : valid(v)) ? [{ index: i, value: v as number }] : [],
  );
  if (measured.length < 2) return null;
  const W = 200;
  const H = 30;
  const pad = 3;
  const vals = measured.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = Math.max(1, max - min);
  const xy: Array<[number, number]> = measured.map((p) => [
    (p.index / Math.max(1, values.length - 1)) * W,
    H - pad - ((p.value - min) / span) * (H - 2 * pad),
  ]);
  const gapFlags = measured.map((p, idx) => idx > 0 && p.index > measured[idx - 1].index + 1);
  const { solidPath, dashedPath } = trendPaths(xy, true, gapFlags);
  return (
    <svg
      className="pace-sparkline"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {solidPath && (
        <path
          d={solidPath}
          fill="none"
          stroke={color}
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {dashedPath && (
        <path
          d={dashedPath}
          fill="none"
          stroke={color}
          strokeWidth="1.4"
          strokeDasharray="3 3"
          strokeOpacity="0.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}

export interface TrendChartProps {
  days: Array<{ date: string; [key: string]: unknown }>;
  metric: MetricKey | "weight";
  label: string;
  unit: string;
  color: "green" | "purple" | "orange" | "blue";
  stepsGoal?: number;
  selectedDate: string;
  isMobile?: boolean;
  privacyMasked?: boolean;
  onSelectDate: (date: string) => void;
}

type InspectTarget =
  | { kind: "measured"; measuredIdx: number }
  | { kind: "interpolated"; dayIndex: number; date: string; value: number; cy: number };

interface SeriesPoint {
  date: string;
  index: number;
  value: number;
  displayValue: number;
  gapBefore: boolean;
}

export function TrendChart({
  days,
  metric,
  label,
  unit,
  color,
  stepsGoal = 10000,
  selectedDate,
  isMobile = false,
  privacyMasked = false,
  onSelectDate,
}: TrendChartProps) {
  const gradId = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [inspect, setInspect] = useState<InspectTarget | null>(null);

  const series = useMemo(
    () =>
      buildTrendSeries(days, metric, { denseThreshold: isMobile ? 18 : 30 }) as {
        measured: Array<{ date: string; index: number; value: number }>;
        points: SeriesPoint[];
        dense: boolean;
        averaged: boolean;
        hasGaps: boolean;
      },
    [days, metric, isMobile],
  );
  const { measured, points, dense, averaged, hasGaps } = series;

  const measuredByDayIndex = useMemo(
    () => new Map(points.map((p, idx) => [p.index, idx])),
    [points],
  );

  if (!measured.length) {
    return <div className="pace-empty">这段时间还没有{label}记录。</div>;
  }

  const values = measured.map((d) => d.value);
  const W = isMobile ? 360 : 760;
  const H = 224;
  const left = 44;
  const right = 20;
  const top = 22;
  const bottom = 34;

  const isWeight = metric === "weight";

  const rawMax = Math.max(...values);
  const rawMin = Math.min(...values);
  const max = isWeight
    ? Math.ceil((rawMax + 0.5) * 2) / 2
    : Math.max(rawMax, metric === "steps" ? stepsGoal : 0) * 1.16 || 1;
  const min = isWeight
    ? Math.floor((rawMin - 0.5) * 2) / 2
    : metric === "steps" || metric === "sleep"
    ? 0
    : Math.max(0, rawMin - (rawMax - rawMin || 5) * 0.7);

  const x = (index: number) => left + (index * (W - left - right)) / Math.max(1, days.length - 1);
  const y = (value: number) => top + (1 - (value - min) / Math.max(0.001, max - min)) * (H - top - bottom);

  const strokeColor = COLOR_MAP[color] ?? "var(--ks-accent)";
  const xy: Array<[number, number]> = points.map((p) => [x(p.index), y(p.displayValue)]);
  const smooth = isWeight || dense;
  const { fullPath, solidPath, dashedPath, spans } = trendPaths(
    xy,
    smooth,
    points.map((p) => p.gapBefore),
  ) as {
    fullPath: string;
    solidPath: string;
    dashedPath: string;
    spans: number[][];
    hasGaps: boolean;
  };

  const divisions = Math.min(Math.max(1, days.length - 1), isMobile ? 4 : 6);
  const labelIndices = Array.from({ length: divisions + 1 }, (_, i) =>
    Math.round((i * (days.length - 1)) / Math.max(1, divisions)),
  );

  const formatMetricValue = (val: number) =>
    metric === "sleep"
      ? durationText(val)
      : `${valueText(val, metric === "hrv" || isWeight ? 1 : 0)} ${unit}`;

  const formatReading = (target: InspectTarget) => {
    if (target.kind === "interpolated") {
      if (privacyMasked) return `${target.date} · 无记录`;
      return `${target.date} · 无记录 · 插值约 ${formatMetricValue(target.value)}`;
    }
    const pt = measured[target.measuredIdx];
    if (!pt) return "";
    if (privacyMasked) return `${pt.date} · ••••`;
    return `${pt.date} · ${formatMetricValue(pt.value)}`;
  };

  const nearestMeasuredIdx = (svgX: number) => {
    let nearest = 0;
    let bestDist = Infinity;
    for (let i = 0; i < measured.length; i++) {
      const dist = Math.abs(x(measured[i].index) - svgX);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = i;
      }
    }
    return nearest;
  };

  const locate = (clientX: number): InspectTarget => {
    const svg = svgRef.current;
    if (!svg) return { kind: "measured", measuredIdx: 0 };
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return { kind: "measured", measuredIdx: 0 };
    const svgX = ((clientX - rect.left) / rect.width) * W;
    if (isWeight || days.length <= 1 || points.length <= 1) {
      return { kind: "measured", measuredIdx: nearestMeasuredIdx(svgX) };
    }
    const rawDay = Math.round(((svgX - left) / Math.max(1, W - left - right)) * (days.length - 1));
    const dayIndex = Math.min(points.at(-1)!.index, Math.max(points[0].index, rawDay));
    const exactIdx = measuredByDayIndex.get(dayIndex);
    if (exactIdx !== undefined) {
      return { kind: "measured", measuredIdx: exactIdx };
    }
    const interp = interpolateSeriesAt(points, dayIndex) as {
      segIdx: number;
      t: number;
      value: number;
      displayValue: number;
    } | null;
    if (interp && days[dayIndex]) {
      return {
        kind: "interpolated",
        dayIndex,
        date: days[dayIndex].date,
        value: interp.value,
        cy: evaluateCurveY(xy, spans, interp.segIdx, interp.t) as number,
      };
    }
    return { kind: "measured", measuredIdx: nearestMeasuredIdx(svgX) };
  };

  const activeTarget =
    inspect === null
      ? null
      : inspect.kind === "measured"
      ? measured[inspect.measuredIdx]
        ? inspect
        : null
      : days[inspect.dayIndex]?.date === inspect.date
      ? inspect
      : null;

  const activeMeasured =
    activeTarget?.kind === "measured" ? measured[activeTarget.measuredIdx] : null;
  const activeCx =
    activeTarget?.kind === "measured" && activeMeasured
      ? x(activeMeasured.index)
      : activeTarget?.kind === "interpolated"
      ? x(activeTarget.dayIndex)
      : 0;
  const activeCy =
    activeTarget?.kind === "measured" && activeMeasured
      ? y(activeMeasured.value)
      : activeTarget?.kind === "interpolated"
      ? activeTarget.cy
      : 0;

  const chartBadge =
    averaged && hasGaps
      ? "7 日均线 · 虚线为插值"
      : averaged
      ? "7 日均线"
      : hasGaps
      ? "虚线为插值"
      : null;

  return (
    <div className="pace-trend-plot">
      {chartBadge && <span className="pace-trend-smoothing">{chartBadge}</span>}
      {activeTarget && (
        <output className="pace-trend-reading ks-tnum" aria-live="polite">
          {formatReading(activeTarget)}
        </output>
      )}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="pace-trend-svg"
        tabIndex={0}
        role="slider"
        aria-label={`${label}趋势图`}
        aria-valuemin={1}
        aria-valuemax={measured.length}
        aria-valuenow={
          (activeTarget?.kind === "measured" ? activeTarget.measuredIdx : measured.length - 1) + 1
        }
        onPointerMove={(e) => setInspect(locate(e.clientX))}
        onPointerLeave={() => setInspect(null)}
        onClick={(e) => {
          const target = locate(e.clientX);
          setInspect(target);
          onSelectDate(
            target.kind === "measured" ? measured[target.measuredIdx].date : target.date,
          );
        }}
        onFocus={() => {
          const sel = measured.findIndex((p) => p.date === selectedDate);
          setInspect({ kind: "measured", measuredIdx: sel >= 0 ? sel : measured.length - 1 });
        }}
        onBlur={() => setInspect(null)}
        onKeyDown={(e) => {
          const cur =
            activeTarget?.kind === "measured" ? activeTarget.measuredIdx : measured.length - 1;
          const map: Record<string, number> = {
            ArrowLeft: cur - 1,
            ArrowDown: cur - 1,
            ArrowRight: cur + 1,
            ArrowUp: cur + 1,
            Home: 0,
            End: measured.length - 1,
          };
          if (e.key in map) {
            e.preventDefault();
            setInspect({
              kind: "measured",
              measuredIdx: Math.min(measured.length - 1, Math.max(0, map[e.key])),
            });
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelectDate(measured[cur].date);
          }
        }}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.16" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.03" />
          </linearGradient>
        </defs>

        {[0, 1, 2, 3].map((i) => {
          const v = min + ((max - min) * i) / 3;
          const yPos = y(v);
          const tick =
            metric === "steps"
              ? `${Math.round(v / 1000)}k`
              : metric === "sleep"
              ? `${Math.round(v / 60)}h`
              : isWeight
              ? v.toFixed(1)
              : String(Math.round(v));
          return (
            <g key={i}>
              <line x1={left} x2={W - right} y1={yPos} y2={yPos} className="pace-chart-gridline" />
              <text x={left - 10} y={yPos + 4} textAnchor="end" className="pace-chart-axis">
                {privacyMasked ? "••" : tick}
              </text>
            </g>
          );
        })}

        {metric === "steps" && stepsGoal > min && stepsGoal < max && (
          <g className="pace-chart-goal">
            <line x1={left} x2={W - right} y1={y(stepsGoal)} y2={y(stepsGoal)} />
            <text x={left + 6} y={y(stepsGoal) - 5}>
              目标
            </text>
          </g>
        )}

        {xy.length === 1 ? (
          dense ? (
            <circle cx={xy[0][0]} cy={xy[0][1]} r="2.6" fill={strokeColor} />
          ) : null
        ) : (
          <g>
            {!isWeight && fullPath && (
              <path
                d={`${fullPath} L${xy.at(-1)![0]},${H - bottom} L${xy[0][0]},${H - bottom} Z`}
                fill={`url(#${gradId})`}
              />
            )}
            {solidPath && (
              <path
                d={solidPath}
                fill="none"
                stroke={strokeColor}
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {dashedPath && (
              <path
                d={dashedPath}
                fill="none"
                stroke={strokeColor}
                strokeWidth="1.8"
                strokeDasharray="5 4"
                strokeOpacity="0.68"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </g>
        )}

        {!dense &&
          measured.map((pt) => {
            const selected = pt.date === selectedDate;
            return (
              <circle
                key={pt.date}
                cx={x(pt.index)}
                cy={y(pt.value)}
                r={selected ? 4.5 : 2.6}
                fill={selected ? strokeColor : "var(--ks-chart-halo)"}
                stroke={strokeColor}
                strokeWidth={selected ? 2 : 1.4}
              />
            );
          })}

        {labelIndices.map((idx, i) => {
          const d = days[idx];
          if (!d) return null;
          return (
            <text
              key={`${idx}-${i}`}
              x={x(idx)}
              y={H - 8}
              textAnchor="middle"
              className="pace-chart-axis"
            >
              {Number(d.date.slice(5, 7))}/{Number(d.date.slice(8))}
            </text>
          );
        })}

        {activeTarget && (
          <g pointerEvents="none">
            <line
              x1={activeCx}
              x2={activeCx}
              y1={top}
              y2={H - bottom}
              stroke={strokeColor}
              strokeWidth="1.2"
              strokeDasharray="3 3"
              opacity="0.7"
            />
            <circle
              cx={activeCx}
              cy={activeCy}
              r={activeTarget.kind === "interpolated" ? 4.2 : 5}
              fill={activeTarget.kind === "interpolated" ? "var(--ks-chart-halo)" : strokeColor}
              stroke={activeTarget.kind === "interpolated" ? strokeColor : "var(--ks-chart-halo)"}
              strokeWidth="2.2"
            />
          </g>
        )}
      </svg>
    </div>
  );
}

export interface TrendPanelProps {
  days: HealthDay[];
  today: string;
  rangeDays: number;
  metric: MetricKey;
  allowedMetrics?: MetricKey[];
  title?: string;
  stepsGoal: number;
  selectedDate: string;
  isMobile?: boolean;
  privacyMasked?: boolean;
  onChangeMetric: (m: MetricKey) => void;
  onSelectDate: (date: string) => void;
}

const METRIC_ICONS: Record<MetricKey, typeof Footprints> = {
  steps: Footprints,
  sleep: Moon,
  rhr: Heart,
  hrv: Activity,
};

export function TrendPanel({
  days,
  today,
  rangeDays,
  metric,
  allowedMetrics = ["steps", "sleep", "rhr", "hrv"],
  title = "近期趋势",
  stepsGoal,
  selectedDate,
  isMobile = false,
  privacyMasked = false,
  onChangeMetric,
  onSelectDate,
}: TrendPanelProps) {
  const activeMetric = allowedMetrics.includes(metric) ? metric : allowedMetrics[0];
  const info = METRIC_INFO[activeMetric];
  const measured = days.filter((d) => hasMetricReading(activeMetric, d[activeMetric]));
  const completed = measured.filter((d) => activeMetric !== "steps" || d.date < today);
  const mean = average(completed.map((d) => d[activeMetric] as number));
  const hitDays =
    activeMetric === "steps" ? measured.filter((d) => (d.steps as number) >= stepsGoal).length : null;
  const meanParts: Array<[string, string]> = privacyMasked
    ? [["••••", ""]]
    : mean === null
    ? [["—", ""]]
    : activeMetric === "sleep"
    ? [
        [String(Math.floor(Math.round(mean) / 60)), "小时"],
        [String(Math.round(mean) % 60), "分"],
      ]
    : [[valueText(mean, activeMetric === "hrv" ? 1 : 0), info.unit]];

  return (
    <section className="pace-card pace-trend-card">
      <div className="pace-card-head">
        <h2 className="pace-card-title">{title}</h2>
        <div className="ks-seg" style={{ flexWrap: "wrap" }} role="group" aria-label="趋势指标">
        {allowedMetrics.map((key) => {
          const meta = METRIC_INFO[key];
          const IconComp = METRIC_ICONS[key];
          return (
            <button
              key={key}
              type="button"
              className={`ks-seg-btn ${activeMetric === key ? "is-active" : ""}`}
              style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
              onClick={() => onChangeMetric(key)}
            >
              <IconComp size={13} />
              {meta.shortName}
            </button>
          );
        })}
        </div>
      </div>

      <div className="pace-trend-summary chart-summary">
        <div>
          <div className="pace-trend-summary-label">
            近 {rangeDays} 天 · 平均{info.name}
          </div>
          <div className="pace-trend-summary-val ks-tnum">
            {meanParts.map(([num, unit], i) => (
              <span key={i}>
                {num}
                {unit && <small>{unit}</small>}
              </span>
            ))}
          </div>
        </div>
        <div className="pace-trend-summary-meta">
          {measured.length} 天有记录{hitDays !== null ? ` · ${hitDays} 天达标` : ""}
        </div>
      </div>

      <TrendChart
        days={days as unknown as Array<{ date: string; [key: string]: unknown }>}
        metric={activeMetric}
        label={info.name}
        unit={info.unit}
        color={info.color}
        stepsGoal={stepsGoal}
        selectedDate={selectedDate}
        isMobile={isMobile}
        privacyMasked={privacyMasked}
        onSelectDate={onSelectDate}
      />
    </section>
  );
}
