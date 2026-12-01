import { useId, useMemo, useRef, useState } from "react";
import { Activity, Footprints, Heart, Moon } from "lucide-react";
import { trendPath } from "../../public/trend-image.js";
import type { HealthDay, MetricKey } from "../types";
import {
  average,
  durationText,
  fmtDurationCompact,
  METRIC_INFO,
  valid,
  valueText,
} from "../utils/format";

const COLOR_MAP: Record<string, string> = {
  green: "var(--ks-accent)",
  purple: "var(--ks-accent-2)",
  orange: "#e07a5f",
  blue: "#3b82f6",
};

export function Sparkline({
  values,
  color = "var(--ks-accent)",
}: {
  values: Array<number | null | undefined>;
  color?: string;
}) {
  const present = values.filter(valid);
  if (present.length < 2) return null;
  const min = Math.min(...present);
  const max = Math.max(...present);
  const span = Math.max(1, max - min);
  const segments: string[][] = [];
  let cur: string[] = [];
  values.forEach((v, i) => {
    if (!valid(v)) {
      if (cur.length) segments.push(cur);
      cur = [];
    } else {
      const x = 2 + (i / Math.max(1, values.length - 1)) * 86;
      const y = 26 - ((v - min) / span) * 22;
      cur.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
  });
  if (cur.length) segments.push(cur);
  return (
    <svg viewBox="0 0 90 30" style={{ width: 88, height: 28, display: "block" }} aria-hidden="true">
      {segments.map((seg, idx) =>
        seg.length > 1 ? (
          <polyline
            key={idx}
            points={seg.join(" ")}
            fill="none"
            stroke={color}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null,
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
  const [inspectIdx, setInspectIdx] = useState<number | null>(null);

  const measured = useMemo(
    () =>
      days.flatMap((day, index) => {
        const val = day[metric];
        return valid(val) ? [{ date: day.date, index, value: val }] : [];
      }),
    [days, metric],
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
  const dense = measured.length > (isMobile ? 18 : 30);
  const averaged = dense && !isWeight;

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

  const segments: Array<typeof measured> = [];
  for (const pt of measured) {
    const last = segments.at(-1);
    if (!last || (!isWeight && pt.index !== last.at(-1)!.index + 1)) {
      segments.push([pt]);
    } else {
      last.push(pt);
    }
  }

  const divisions = Math.min(Math.max(1, days.length - 1), isMobile ? 4 : 6);
  const labelIndices = Array.from({ length: divisions + 1 }, (_, i) =>
    Math.round((i * (days.length - 1)) / Math.max(1, divisions)),
  );

  const formatReading = (pt: { date: string; value: number }) => {
    if (privacyMasked) return `${pt.date} · ••••`;
    if (metric === "sleep") return `${pt.date} · ${durationText(pt.value)}`;
    return `${pt.date} · ${valueText(pt.value, metric === "hrv" || isWeight ? 1 : 0)} ${unit}`;
  };

  const locate = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return 0;
    const svgX = ((clientX - rect.left) / rect.width) * W;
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

  const activePoint = inspectIdx !== null ? measured[inspectIdx] : null;
  const activeCx = activePoint ? x(activePoint.index) : 0;
  const activeCy = activePoint ? y(activePoint.value) : 0;

  return (
    <div className="pace-trend-plot">
      {averaged && <span className="pace-trend-smoothing">7 日均线</span>}
      {activePoint && (
        <output className="pace-trend-reading ks-tnum" aria-live="polite">
          {formatReading(activePoint)}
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
        aria-valuenow={(inspectIdx ?? measured.length - 1) + 1}
        onPointerMove={(e) => setInspectIdx(locate(e.clientX))}
        onPointerLeave={() => setInspectIdx(null)}
        onClick={(e) => {
          const idx = locate(e.clientX);
          setInspectIdx(idx);
          onSelectDate(measured[idx].date);
        }}
        onFocus={() => {
          const sel = measured.findIndex((p) => p.date === selectedDate);
          setInspectIdx(sel >= 0 ? sel : measured.length - 1);
        }}
        onBlur={() => setInspectIdx(null)}
        onKeyDown={(e) => {
          const cur = inspectIdx ?? measured.length - 1;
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
            setInspectIdx(Math.min(measured.length - 1, Math.max(0, map[e.key])));
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelectDate(measured[cur].date);
          }
        }}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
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

        {segments.map((seg, sIdx) => {
          const pts: Array<[number, number]> = seg.map((d, idx) => {
            const displayed = averaged
              ? average(seg.slice(Math.max(0, idx - 3), idx + 4).map((p) => p.value)) ?? d.value
              : d.value;
            return [x(d.index), y(displayed)];
          });
          if (pts.length === 1) {
            return dense ? (
              <circle key={sIdx} cx={pts[0][0]} cy={pts[0][1]} r="2.6" fill={strokeColor} />
            ) : null;
          }
          const dPath = trendPath(pts, isWeight || dense);
          return (
            <g key={sIdx}>
              {!isWeight && (
                <path
                  d={`${dPath} L${pts.at(-1)![0]},${H - bottom} L${pts[0][0]},${H - bottom} Z`}
                  fill={`url(#${gradId})`}
                />
              )}
              <path
                d={dPath}
                fill="none"
                stroke={strokeColor}
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          );
        })}

        {!dense &&
          measured.map((pt) => {
            const selected = pt.date === selectedDate;
            return (
              <circle
                key={pt.date}
                cx={x(pt.index)}
                cy={y(pt.value)}
                r={selected ? 5 : 3.2}
                fill={selected ? strokeColor : "var(--ks-chart-halo)"}
                stroke={strokeColor}
                strokeWidth={selected ? 2 : 1.8}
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

        {activePoint && (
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
              r="5"
              fill={strokeColor}
              stroke="var(--ks-chart-halo)"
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
  const measured = days.filter((d) => valid(d[activeMetric]));
  const completed = measured.filter((d) => activeMetric !== "steps" || d.date < today);
  const mean = average(completed.map((d) => d[activeMetric] as number));

  return (
    <section className="pace-card">
      <div className="pace-card-head">
        <div>
          <h2 className="pace-card-title">{title}</h2>
          <div className="ks-sync-muted">
            平均{info.name}{" "}
            <strong className="ks-tnum" style={{ color: "var(--ks-text)", fontSize: 14 }}>
              {privacyMasked
                ? "••••"
                : activeMetric === "sleep"
                ? fmtDurationCompact(mean !== null ? Math.round(mean) : null)
                : `${valueText(mean, activeMetric === "hrv" ? 1 : 0)} ${info.unit}`}
            </strong>
            <span> · {measured.length} 天有记录</span>
          </div>
        </div>
        <span className="ks-sync-badge">近 {rangeDays} 天</span>
      </div>

      <div className="ks-seg" style={{ marginBottom: 12, flexWrap: "wrap" }} role="group" aria-label="趋势指标">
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
