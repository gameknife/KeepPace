import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, FolderOpen, Save, X } from "lucide-react";
import { getWordmarkSrc } from "@keep-suite/brand";
import type { ResolvedTheme } from "@keep-suite/tokens";
import { FocusSheet } from "@keep-suite/ui";
import posterSerifUrl from "../assets/fonts/keeppace-serif.woff2?url";
import { workoutDisplay } from "../../public/assistant.js";
import { availableHeatmapYears, buildHeatmapGrid, HEATMAP_METRICS } from "../../public/heatmap.js";
import { formatPace } from "../../public/pace.js";
import { routeGeometry } from "../../public/route-geometry.js";
import { posterStory, posterTrend, shareReadings } from "../../public/trend-image.js";
import { isTauriRuntime, paceApi } from "../api";
import type { HealthDashboard, RouteData, ShareRequest, WorkoutRecord } from "../types";
import { METRIC_INFO, valueText } from "../utils/format";

export interface SharePosterSheetProps {
  request: ShareRequest | null;
  dashboard: HealthDashboard | null;
  defaultRange: { from: string; to: string };
  theme: ResolvedTheme;
  isMobile: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
}

/* ── 森系手记 · Poster design tokens ──
   Paper ground + pale sage plate (light) / deep forest ground (林间夜读, dark).
   Posters carry KeepPace's own sage identity regardless of the app palette. */
interface PosterTokens {
  ground: string;
  plate: string;
  ink: string;
  ink2: string;
  muted: string;
  accent: string;
  leaf: string;
  leafSoft: string;
  leafFill: string;
  leafFillSoft: string;
  guide: string;
  divider: string;
  heat: string[];
  emblem: [string, string];
}

const POSTER_TOKENS: Record<ResolvedTheme, PosterTokens> = {
  light: {
    ground: "#f4f1e9",
    plate: "#e3eadb",
    ink: "#1f2a23",
    ink2: "#3b443d",
    muted: "#646a60",
    accent: "#2f5a3e",
    leaf: "#a3bba1",
    leafSoft: "#b3c7b0",
    leafFill: "rgba(255,255,255,0.4)",
    leafFillSoft: "rgba(255,255,255,0.3)",
    guide: "#9db59b",
    divider: "#cfcdc2",
    heat: ["#f4f1e9", "#cbdac2", "#9dbb9c", "#5f8a68", "#2f5a3e"],
    emblem: ["#4d8d60", "#326644"],
  },
  dark: {
    ground: "#1b2620",
    plate: "#243329",
    ink: "#ece8dc",
    ink2: "#cfd3c8",
    muted: "#a7b0a2",
    accent: "#a9c9a6",
    leaf: "rgba(169,201,166,0.42)",
    leafSoft: "rgba(169,201,166,0.32)",
    leafFill: "rgba(169,201,166,0.07)",
    leafFillSoft: "rgba(169,201,166,0.05)",
    guide: "rgba(169,201,166,0.55)",
    divider: "rgba(236,232,220,0.18)",
    heat: ["#1b2620", "#2f4a38", "#4f7a5a", "#7fa982", "#b5d4b0"],
    emblem: ["#79b886", "#4e8c60"],
  },
};

const POSTER_FONT = "KeepPace Serif";
const SERIF = `"${POSTER_FONT}", "Noto Serif SC", "Source Han Serif SC", "Songti SC", STSong, serif`;
const SANS = '"Segoe UI Variable", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
const DAY_MS = 86400000;
const CN_MONTHS = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];
const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
/* The in-app BrandEmblem glyph (24×24 box), so the poster mark matches the software. */
const EMBLEM_GLYPH = "M1.8 12.6h4.4l2.5 3.4L11.6 4.5l3.2 15 2.5-9.5 1.7 2.6h3.2";
const WORDMARK_RATIO = 54 / 38;

const TREND_SHARE_METRICS: Record<string, { name: string; unit: string; color: string }> = {
  weight: { name: "体重", unit: "kg", color: "green" },
  steps: METRIC_INFO.steps,
  walking: { name: "步行距离", unit: "km", color: "green" },
  distanceKm: { name: "全天距离", unit: "km", color: "blue" },
  azm: { name: "活跃区间", unit: "分钟", color: "green" },
  totalCalories: { name: "每日总消耗", unit: "kcal", color: "orange" },
  sleep: METRIC_INFO.sleep,
  rhr: METRIC_INFO.rhr,
  hrv: METRIC_INFO.hrv,
};

const monthDay = (date: string) => `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日`;
const dotDate = (date: string) => date.replaceAll("-", ".");
const shortDate = (date: string) => `${date.slice(5, 7)}.${date.slice(8, 10)}`;

function periodLabel(from: string, to: string) {
  const fm = Number(from.slice(5, 7));
  const tm = Number(to.slice(5, 7));
  if (from.slice(0, 7) === to.slice(0, 7)) return `${CN_MONTHS[fm - 1]}月`;
  if (from.slice(0, 4) === to.slice(0, 4)) return `${CN_MONTHS[fm - 1]}月至${CN_MONTHS[tm - 1]}月`;
  return `${from.slice(0, 4)}.${fm} — ${to.slice(0, 4)}.${tm}`;
}

function rangeLabel(from: string, to: string) {
  if (from === to) return dotDate(from);
  return from.slice(0, 4) === to.slice(0, 4)
    ? `${dotDate(from)} — ${shortDate(to)}`
    : `${dotDate(from)} — ${dotDate(to)}`;
}

function dayPart(iso?: string) {
  if (!iso) return "";
  const hour = new Date(iso).getHours();
  if (Number.isNaN(hour)) return "";
  if (hour < 5) return "深夜";
  if (hour < 8) return "清晨";
  if (hour < 11) return "上午";
  if (hour < 13) return "中午";
  if (hour < 17) return "下午";
  if (hour < 19) return "傍晚";
  return "夜晚";
}

function clockDuration(seconds: number) {
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return `${h ? `${h}:` : ""}${mm}:${String(s).padStart(2, "0")}`;
}

/* ── Canvas text helpers ── */

function setText(
  ctx: CanvasRenderingContext2D,
  weight: number,
  size: number,
  color: string,
  align: CanvasTextAlign = "center",
  family = SERIF,
  spacingEm = 0,
) {
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.letterSpacing = `${(size * spacingEm).toFixed(2)}px`;
  return size * spacingEm;
}

/** Centered text with tracking: canvas adds the spacing after the last glyph too, so nudge it back. */
function fillTracked(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  ctx.fillText(text, x + spacing / 2, y);
}

function fitSize(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, maxWidth: number) {
  let s = size;
  ctx.letterSpacing = "0px";
  for (; s > size * 0.55; s -= 2) {
    ctx.font = `${weight} ${s}px ${SERIF}`;
    if (ctx.measureText(text).width <= maxWidth) break;
  }
  return s;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const lines: string[] = [];
  let line = "";
  for (const ch of text) {
    if (line && ctx.measureText(line + ch).width > maxWidth) {
      lines.push(line);
      line = "";
      if (lines.length === maxLines) break;
    }
    line += ch;
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

/** Big light numeral with its unit in accent green, centered as one group. */
function drawFigure(
  ctx: CanvasRenderingContext2D,
  figure: string,
  unit: string,
  cx: number,
  baseline: number,
  size: number,
  maxWidth: number,
  t: PosterTokens,
) {
  const unitSize = Math.max(14, Math.round(size * 0.2));
  ctx.letterSpacing = "0px";
  ctx.font = `400 ${unitSize}px ${SERIF}`;
  const uw = unit ? ctx.measureText(unit).width + 8 : 0;
  const s = fitSize(ctx, figure, 300, size, maxWidth - uw);
  setText(ctx, 300, s, t.ink, "left", SERIF, -0.02);
  const fw = ctx.measureText(figure).width;
  const x0 = cx - (fw + uw) / 2;
  ctx.fillText(figure, x0, baseline);
  if (unit) {
    setText(ctx, 400, unitSize, t.accent, "left");
    ctx.fillText(unit, x0 + fw + 8, baseline);
  }
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  cx: number,
  top: number,
  title: string,
  kicker: string,
  t: PosterTokens,
  kickerTracking = 0.3,
) {
  fillTracked(ctx, title, cx, top + 13, setText(ctx, 600, 13, t.ink, "center", SERIF, 0.32));
  fillTracked(ctx, kicker, cx, top + 33, setText(ctx, 500, 10.5, t.accent, "center", SANS, kickerTracking));
}

function drawCaption(ctx: CanvasRenderingContext2D, caption: string, cx: number, baseline: number, maxWidth: number, t: PosterTokens) {
  if (!caption) return;
  setText(ctx, 400, 14.5, t.ink2, "left", SERIF, 0.04);
  const open = "“";
  const close = "”";
  const ow = ctx.measureText(open).width;
  const body = ctx.measureText(caption).width > maxWidth - ow * 2 ? wrapLines(ctx, caption, maxWidth - ow * 2, 1)[0] : caption;
  const bw = ctx.measureText(body).width;
  const cw = ctx.measureText(close).width;
  let x = cx - (ow + bw + cw) / 2;
  ctx.fillStyle = t.accent;
  ctx.fillText(open, x, baseline);
  x += ow;
  ctx.fillStyle = t.ink2;
  ctx.fillText(body, x, baseline);
  x += bw;
  ctx.fillStyle = t.accent;
  ctx.fillText(close, x, baseline);
}

/* ── Brand lockup: the in-app emblem + the suite's SVG wordmark ── */

function drawEmblem(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, t: PosterTokens) {
  ctx.save();
  const grad = ctx.createLinearGradient(x, y, x + size, y + size);
  grad.addColorStop(0, t.emblem[0]);
  grad.addColorStop(1, t.emblem[1]);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, Math.round(size * 0.27));
  ctx.fill();
  const glyph = Math.round(size * 0.62);
  ctx.translate(x + (size - glyph) / 2, y + (size - glyph) / 2);
  ctx.scale(glyph / 24, glyph / 24);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(new Path2D(EMBLEM_GLYPH));
  ctx.restore();
}

function drawLockup(
  ctx: CanvasRenderingContext2D,
  cx: number,
  top: number,
  iconSize: number,
  wordmarkHeight: number,
  t: PosterTokens,
  wordmark: HTMLImageElement | null,
) {
  const ratio = wordmark?.naturalWidth && wordmark.naturalHeight ? wordmark.naturalWidth / wordmark.naturalHeight : WORDMARK_RATIO;
  const ww = wordmarkHeight * ratio;
  const x0 = cx - (iconSize + 10 + ww) / 2;
  drawEmblem(ctx, x0, top + (wordmarkHeight - iconSize) / 2, iconSize, t);
  if (wordmark) {
    ctx.drawImage(wordmark, x0 + iconSize + 10, top, ww, wordmarkHeight);
  } else {
    setText(ctx, 600, wordmarkHeight * 0.5, t.ink, "left");
    ctx.fillText("知律", x0 + iconSize + 10, top + wordmarkHeight * 0.55);
  }
}

/* ── Botanical decoration: an opposite-leaf fern and an alternate-leaf twig, never mirrored ── */

type SprigSpec = [bx: number, by: number, cx: number, cy: number, tx: number, ty: number, n: number, maxL: number, ang: number, alt: boolean];

function sprigPath([bx, by, cx, cy, tx, ty, n, maxL, ang, alt]: SprigSpec) {
  const path = new Path2D();
  const at = (s: number): [number, number] => [
    (1 - s) * (1 - s) * bx + 2 * (1 - s) * s * cx + s * s * tx,
    (1 - s) * (1 - s) * by + 2 * (1 - s) * s * cy + s * s * ty,
  ];
  const slope = (s: number): [number, number] => [
    2 * (1 - s) * (cx - bx) + 2 * s * (tx - cx),
    2 * (1 - s) * (cy - by) + 2 * s * (ty - cy),
  ];
  path.moveTo(bx, by);
  path.quadraticCurveTo(cx, cy, tx, ty);
  for (let i = 0; i < n; i++) {
    const s = 0.1 + (0.86 * i) / n;
    const [px, py] = at(s);
    const [dx, dy] = slope(s);
    const a = Math.atan2(dy, dx);
    for (const side of alt ? [i % 2 ? 1 : -1] : [1, -1]) {
      const a2 = a + side * ang * (alt ? 1 : 1 + 0.08 * Math.sin(i * 1.7));
      const len = maxL * (alt ? 1 - s * 0.45 : 1 - s * 0.72);
      const ex = px + Math.cos(a2) * len;
      const ey = py + Math.sin(a2) * len;
      const mx = (px + ex) / 2;
      const my = (py + ey) / 2;
      const w = len * (alt ? 0.38 : 0.3);
      const pa = a2 + Math.PI / 2;
      path.moveTo(px, py);
      path.quadraticCurveTo(mx + Math.cos(pa) * w, my + Math.sin(pa) * w, ex, ey);
      path.quadraticCurveTo(mx - Math.cos(pa) * w, my - Math.sin(pa) * w, px, py);
    }
  }
  return path;
}

function drawSprigs(ctx: CanvasRenderingContext2D, x: number, y: number, t: PosterTokens, fern: SprigSpec, twig: SprigSpec) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = "round";
  for (const [spec, fill, stroke, width] of [
    [fern, t.leafFill, t.leaf, 0.8],
    [twig, t.leafFillSoft, t.leafSoft, 0.7],
  ] as const) {
    const path = sprigPath(spec);
    ctx.fillStyle = fill;
    ctx.fill(path);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke(path);
  }
  ctx.restore();
}

function beginPlate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: PosterTokens) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = t.plate;
  ctx.fillRect(x, y, w, h);
}

function cubicSpans(points: Array<[number, number]>, flatStart = false, flatEnd = false) {
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i][1]) / Math.max(0.001, x - points[i][0]));
  const tangents = points.map((_, i) => {
    if (i === 0) return flatStart ? 0 : slopes[0] ?? 0;
    if (i === points.length - 1) return flatEnd ? 0 : slopes.at(-1) ?? 0;
    const before = slopes[i - 1];
    const after = slopes[i];
    return Math.sign(before) === Math.sign(after)
      ? Math.sign(before) * Math.min(Math.abs(before), Math.abs(after))
      : 0;
  });
  return points.slice(1).map(([x2, y2], i) => {
    const [x1, y1] = points[i];
    const third = (x2 - x1) / 3;
    return [x1 + third, y1 + third * tangents[i], x2 - third, y2 - third * tangents[i + 1], x2, y2] as const;
  });
}

function preparePoster(canvas: HTMLCanvasElement, w: number, h: number, t: PosterTokens) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.letterSpacing = "0px";
  ctx.fillStyle = t.ground;
  ctx.fillRect(0, 0, w, h);
  return ctx;
}

/* ── 阶段手记 (1080×1440) ── */

function drawTrendPoster(
  canvas: HTMLCanvasElement,
  dashboard: HealthDashboard,
  metric: string,
  from: string,
  to: string,
  caption: string,
  t: PosterTokens,
  wordmark: HTMLImageElement | null,
) {
  const readings = shareReadings(dashboard, metric, from, to) as Array<{ date: string; value: number }>;
  if (!readings.length) return false;
  const info = TREND_SHARE_METRICS[metric] ?? METRIC_INFO.steps;
  const W = 540;
  const H = 720;
  const cx = W / 2;
  const ctx = preparePoster(canvas, W, H, t);
  if (!ctx) return false;

  const goal = dashboard.preferences.stepsGoal;
  const story = posterStory(readings, metric, info, goal) as { lead: string; value: number; unit: string; story: string };

  const period = periodLabel(from, to);
  drawHeader(ctx, cx, 48, "阶段手记", `${period} · ${info.name}`, t, /\d/.test(period) ? 0.12 : 0.3);

  // Cover plate
  const px = 52;
  const py = 108;
  const pw = W - 104;
  const ph = 260;
  beginPlate(ctx, px, py, pw, ph, t);
  drawSprigs(ctx, px, py, t, [-18, 270, 36, 238, 124, 204, 14, 32, 1.0, false], [452, -10, 432, 26, 384, 50, 7, 17, 0.85, true]);
  ctx.restore();

  fillTracked(ctx, story.lead, cx, py + 82, setText(ctx, 400, 15, t.ink2, "center", SERIF, 0.06));
  drawFigure(ctx, valueText(story.value, metric === "sleep" || metric === "rhr" ? 1 : 2), story.unit, cx, py + 170, 84, pw - 48, t);
  setText(ctx, 400, 12.5, t.muted);
  ctx.fillText(rangeLabel(from, to), cx, py + 204);

  // Trend line under the plate
  const trend = posterTrend(readings, from) as { points: Array<{ day: number; value: number; gapBefore?: boolean }> };
  const pts = trend.points;
  const top = py + ph + 30;
  const bottom = top + 96;
  const span = (Date.parse(to) - Date.parse(from)) / DAY_MS;
  const values = pts.map((p) => p.value);
  let low = Math.min(...values);
  let high = Math.max(...values);
  const pad = Math.max((high - low) * 0.12, Math.abs(high) * 0.02, 0.1);
  low -= pad;
  high += pad;
  const x = (d: number) => (span ? px + (pw * d) / span : cx);
  const y = (v: number) => bottom - 4 - ((v - low) / (high - low)) * (bottom - top - 8);
  const xy: Array<[number, number]> = pts.map((p) => [x(p.day), y(p.value)]);

  if (xy.length > 1) {
    const spans = cubicSpans(xy, Boolean(pts[1]?.gapBefore), Boolean(pts.at(-1)?.gapBefore));
    const area = new Path2D();
    const solid = new Path2D();
    const dashed = new Path2D();
    area.moveTo(xy[0][0], xy[0][1]);
    let prev: Path2D | null = null;
    spans.forEach((seg, i) => {
      area.bezierCurveTo(seg[0], seg[1], seg[2], seg[3], seg[4], seg[5]);
      const target = pts[i + 1].gapBefore ? dashed : solid;
      if (target !== prev) target.moveTo(xy[i][0], xy[i][1]);
      target.bezierCurveTo(seg[0], seg[1], seg[2], seg[3], seg[4], seg[5]);
      prev = target;
    });
    area.lineTo(xy.at(-1)![0], bottom);
    area.lineTo(xy[0][0], bottom);
    area.closePath();
    ctx.fillStyle = t.plate;
    ctx.fill(area);

    if (metric === "steps" && goal > low && goal < high) {
      ctx.save();
      ctx.strokeStyle = t.guide;
      ctx.lineWidth = 0.8;
      ctx.setLineDash([1, 3]);
      ctx.beginPath();
      ctx.moveTo(px, y(goal));
      ctx.lineTo(px + pw, y(goal));
      ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = t.accent;
    ctx.lineWidth = 1.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke(solid);
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.globalAlpha = 0.6;
    ctx.stroke(dashed);
    ctx.restore();
  } else if (xy.length === 1) {
    ctx.fillStyle = t.accent;
    ctx.beginPath();
    ctx.arc(xy[0][0], xy[0][1], 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  setText(ctx, 400, 11.5, t.muted, span ? "left" : "center");
  ctx.fillText(shortDate(from), span ? px : cx, bottom + 18);
  if (span) {
    ctx.textAlign = "right";
    ctx.fillText(shortDate(to), px + pw, bottom + 18);
  }

  // One-line story
  setText(ctx, 400, 14.5, t.ink2);
  wrapLines(ctx, story.story, pw, 2).forEach((line, i) => ctx.fillText(line, cx, bottom + 52 + i * 26));

  drawCaption(ctx, caption, cx, H - 38 - 30 - 28, pw, t);
  drawLockup(ctx, cx, H - 38 - 30, 28, 30, t, wordmark);
  return true;
}

/* ── 路线手记 (1080×1350) ── */

function drawRoutePoster(
  canvas: HTMLCanvasElement,
  record: WorkoutRecord,
  route: RouteData,
  caption: string,
  t: PosterTokens,
  wordmark: HTMLImageElement | null,
) {
  const W = 540;
  const H = 675;
  const cx = W / 2;
  const ctx = preparePoster(canvas, W, H, t);
  if (!ctx) return;

  const { title } = workoutDisplay(record) as { title: string };
  const month = Number(record.date.slice(5, 7));
  const day = Number(record.date.slice(8, 10));
  const weekday = WEEKDAYS[new Date(`${record.date}T12:00:00Z`).getUTCDay()];
  const part = dayPart(record.start);
  drawHeader(ctx, cx, 48, "路线手记", `${month}月${day}日 · 周${weekday}${part ? ` · ${part}` : ""}`, t, 0.2);

  const titleSize = fitSize(ctx, title, 500, 22, W - 104);
  fillTracked(ctx, title, cx, 124, setText(ctx, 500, titleSize, t.ink, "center", SERIF, 0.08));

  // Map plate
  const px = 52;
  const py = 146;
  const pw = W - 104;
  const ph = 228;
  beginPlate(ctx, px, py, pw, ph, t);
  // Bottom-right only: the corners left free hold the north mark and the scale bar.
  drawSprigs(ctx, px, py, t, [454, 246, 416, 224, 356, 204, 10, 24, 1.0, false], [460, 250, 448, 236, 424, 226, 3, 10, 0.85, true]);

  const geom = routeGeometry(route.points, pw, ph) as {
    positions: Array<{ x: number; y: number }>;
    paths: Array<Array<{ x: number; y: number }>>;
    scaleMeters: number;
    scalePixels: number;
  };
  ctx.translate(px, py);
  ctx.strokeStyle = t.accent;
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const seg of geom.paths) {
    if (seg.length < 2) continue;
    ctx.beginPath();
    seg.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  }

  // Kilometre marks along the track
  const points = route.points;
  const lastDistance = points.at(-1)?.distance;
  if (typeof lastDistance === "number" && lastDistance >= 1000) {
    const km = Math.floor(lastDistance / 1000);
    const step = Math.max(1, Math.ceil(km / 12));
    setText(ctx, 400, 10.5, t.muted);
    ctx.textBaseline = "middle";
    // Push each label outward from the track's centre so it sits beside the line, not on it.
    const mid = geom.positions.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
    const ox = mid.x / geom.positions.length;
    const oy = mid.y / geom.positions.length;
    let next = step;
    points.forEach((point, i) => {
      if (next > km || typeof point.distance !== "number" || point.distance < next * 1000) return;
      const pos = geom.positions[i];
      const len = Math.hypot(pos.x - ox, pos.y - oy) || 1;
      ctx.fillText(String(next), pos.x + ((pos.x - ox) / len) * 11, pos.y + ((pos.y - oy) / len) * 11);
      next += step;
    });
    ctx.textBaseline = "alphabetic";
  }

  const start = geom.positions[0];
  const end = geom.positions.at(-1);
  if (end && start && Math.hypot(end.x - start.x, end.y - start.y) > 12) {
    ctx.fillStyle = t.accent;
    ctx.beginPath();
    ctx.arc(end.x, end.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (start) {
    ctx.fillStyle = t.ground;
    ctx.strokeStyle = t.accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(start.x, start.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // North mark & scale bar
  ctx.strokeStyle = t.muted;
  ctx.fillStyle = t.muted;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(pw - 18, 28);
  ctx.lineTo(pw - 18, 14);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(pw - 18, 9);
  ctx.lineTo(pw - 21.5, 16);
  ctx.lineTo(pw - 14.5, 16);
  ctx.closePath();
  ctx.fill();
  setText(ctx, 400, 10, t.muted);
  ctx.fillText("北", pw - 18, 41);
  if (geom.scalePixels > 0) {
    ctx.beginPath();
    ctx.moveTo(16, ph - 18);
    ctx.lineTo(16, ph - 14);
    ctx.lineTo(16 + geom.scalePixels, ph - 14);
    ctx.lineTo(16 + geom.scalePixels, ph - 18);
    ctx.stroke();
    setText(ctx, 400, 10, t.muted, "left");
    ctx.fillText(
      geom.scaleMeters >= 1000 ? `${valueText(geom.scaleMeters / 1000, 1)} km` : `${valueText(geom.scaleMeters, 0)} m`,
      16,
      ph - 22,
    );
  }
  ctx.restore();

  // Figure
  const distKm =
    typeof record.distanceKm === "number" && record.distanceKm > 0
      ? record.distanceKm
      : route.distanceMeters && route.distanceMeters > 0
      ? route.distanceMeters / 1000
      : null;
  const secs = record.activeSeconds ?? record.elapsedSeconds ?? null;
  if (distKm !== null) {
    drawFigure(ctx, valueText(distKm, 2), "公里", cx, py + ph + 78, 64, pw, t);
  } else {
    drawFigure(ctx, String(Math.round((secs ?? 0) / 60)), "分钟", cx, py + ph + 78, 64, pw, t);
  }

  // Stats row: duration · pace · heart rate
  const stats = [
    typeof secs === "number" && secs > 0 && distKm !== null ? clockDuration(secs) : "",
    record.averagePaceSecondsPerKm && record.averagePaceSecondsPerKm > 0 ? `${formatPace(record.averagePaceSecondsPerKm)} /km` : "",
    typeof record.averageHeartRate === "number"
      ? `${Math.round(record.averageHeartRate)} bpm`
      : typeof record.calories === "number"
      ? `${Math.round(record.calories)} kcal`
      : "",
  ].filter(Boolean);
  if (stats.length) {
    setText(ctx, 400, 15, t.ink2, "left");
    const widths = stats.map((s) => ctx.measureText(s).width);
    const total = widths.reduce((a, b) => a + b, 0) + 32 * stats.length;
    let sx = cx - total / 2;
    const sy = py + ph + 110;
    stats.forEach((s, i) => {
      if (i) {
        ctx.fillStyle = t.divider;
        ctx.fillRect(sx, sy - 13, 0.5, 17);
        ctx.fillStyle = t.ink2;
      }
      ctx.fillText(s, sx + 16, sy);
      sx += widths[i] + 32;
    });
  }

  drawCaption(ctx, caption, cx, H - 38 - 30 - 28, pw, t);
  drawLockup(ctx, cx, H - 38 - 30, 28, 30, t, wordmark);
}

/* ── 年度步履 (1600×1000) ── */

function drawHeatmapPoster(
  canvas: HTMLCanvasElement,
  dashboard: HealthDashboard,
  metric: string,
  scope: string,
  caption: string,
  t: PosterTokens,
  wordmark: HTMLImageElement | null,
) {
  const grid = buildHeatmapGrid(dashboard, metric, scope) as unknown as {
    metric: string;
    scopeLabel: string;
    info: {
      name: string;
      heroLead: string;
      formatTotal: (v: number) => { number: string; unit: string };
      formatAvg: (v: number) => string;
      formatValue: (v: number) => string;
    };
    weeks: Array<Array<{ inRange: boolean; level: number }>>;
    months: Array<{ weekIndex: number; label: string }>;
    stats: {
      recordedDays: number;
      total: number;
      average: number | null;
      maxDay: { date: string; value: number } | null;
      longestStreak: number;
    };
  };
  if (!grid.stats.recordedDays) return false;

  const W = 800;
  const H = 500;
  const cx = W / 2;
  const ctx = preparePoster(canvas, W, H, t);
  if (!ctx) return false;
  const { info, stats } = grid;

  drawHeader(ctx, cx, 46, "年度手记", `${grid.scopeLabel} · ${info.name}`, t);

  // Lead + figure on one line
  const isSleep = grid.metric === "sleep";
  const figure = isSleep ? valueText((stats.average ?? 0) / 60, 1) : info.formatTotal(stats.total).number;
  const unit = isSleep ? "小时" : info.formatTotal(stats.total).unit;
  ctx.letterSpacing = "0px";
  ctx.font = `400 15px ${SERIF}`;
  const lw = ctx.measureText(info.heroLead).width;
  const uw = ctx.measureText(unit).width;
  ctx.font = `300 52px ${SERIF}`;
  const fw = ctx.measureText(figure).width;
  let lx = cx - (lw + 12 + fw + 8 + uw) / 2;
  const base = 144;
  setText(ctx, 400, 15, t.ink2, "left");
  ctx.fillText(info.heroLead, lx, base);
  lx += lw + 12;
  setText(ctx, 300, 52, t.ink, "left", SERIF, -0.02);
  ctx.fillText(figure, lx, base);
  lx += fw + 8;
  setText(ctx, 400, 15, t.accent, "left");
  ctx.fillText(unit, lx, base);

  // Heatmap plate
  const px = 56;
  const py = 168;
  const pw = W - 112;
  const ph = 156;
  beginPlate(ctx, px, py, pw, ph, t);
  drawSprigs(ctx, px, py, t, [-14, 176, 30, 146, 92, 118, 12, 26, 1.0, false], [700, -8, 682, 20, 642, 34, 6, 14, 0.85, true]);
  ctx.restore();

  const cols = Math.max(1, grid.weeks.length);
  const step = Math.min(12, (pw - 40) / cols);
  const cell = step - 2;
  const labelW = 16;
  const blockW = labelW + cols * step - 2;
  const gx = px + (pw - blockW) / 2 + labelW;
  const gy = py + (ph - (16 + 7 * step - 2)) / 2 + 16;
  setText(ctx, 400, 9, t.muted, "left");
  for (const m of grid.months) ctx.fillText(m.label, gx + m.weekIndex * step, gy - 7);
  ctx.textAlign = "right";
  for (const [row, label] of [[0, "一"], [2, "三"], [4, "五"], [6, "日"]] as const) {
    ctx.fillText(label, gx - 5, gy + row * step + cell * 0.85);
  }
  grid.weeks.forEach((week, col) => {
    week.forEach((c, row) => {
      if (!c.inRange) return;
      ctx.fillStyle = t.heat[Math.max(0, Math.min(4, c.level))];
      ctx.beginPath();
      ctx.roundRect(gx + col * step, gy + row * step, cell, cell, 1.5);
      ctx.fill();
    });
  });

  const facts = [
    stats.average !== null ? `日均 ${info.formatAvg(stats.average)}` : "",
    stats.maxDay ? `单日最高 ${info.formatValue(stats.maxDay.value)}（${monthDay(stats.maxDay.date)}）` : "",
    stats.longestStreak ? `最长连续 ${stats.longestStreak} 天` : "",
  ].filter(Boolean);
  setText(ctx, 400, 13, t.ink2);
  ctx.fillText(facts.join(" · "), cx, py + ph + 28, pw);

  drawCaption(ctx, caption, cx, H - 30 - 28 - 22, pw, t);
  drawLockup(ctx, cx, H - 30 - 28, 26, 28, t, wordmark);
  return true;
}

/* ── Assets: bundled serif + the suite's SVG wordmarks ── */

interface PosterAssets {
  wordmarks: Partial<Record<ResolvedTheme, HTMLImageElement>>;
}

function loadImage(src: string) {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  return img.decode().then(() => img).catch(() => null);
}

let assetsPromise: Promise<PosterAssets> | null = null;
function loadPosterAssets(): Promise<PosterAssets> {
  if (!assetsPromise) {
    const face = new FontFace(POSTER_FONT, `url(${posterSerifUrl}) format("woff2")`, { weight: "300 600" });
    const font = face
      .load()
      .then((loaded) => {
        document.fonts.add(loaded);
      })
      .catch(() => undefined);
    assetsPromise = Promise.all([
      font,
      loadImage(getWordmarkSrc("keeppace", "light")),
      loadImage(getWordmarkSrc("keeppace", "dark")),
    ]).then(([, light, dark]) => ({ wordmarks: { light: light ?? undefined, dark: dark ?? undefined } }));
  }
  return assetsPromise;
}

export function SharePosterSheet({
  request,
  dashboard,
  defaultRange,
  theme,
  isMobile,
  onClose,
  onToast,
}: SharePosterSheetProps) {
  const [posterTheme, setPosterTheme] = useState<ResolvedTheme>(theme);
  const [metric, setMetric] = useState("steps");
  const [from, setFrom] = useState(defaultRange.from);
  const [to, setTo] = useState(defaultRange.to);
  const [scope, setScope] = useState("rolling");
  const [caption, setCaption] = useState("");
  const [assets, setAssets] = useState<PosterAssets | null>(null);
  const [hasContent, setHasContent] = useState(true);
  const [savedPath, setSavedPath] = useState("");
  const [saving, setSaving] = useState(false);
  const [copying, setCopying] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const years = useMemo(
    () => (dashboard ? (availableHeatmapYears(dashboard) as number[]) : []),
    [dashboard],
  );

  useEffect(() => {
    if (request) void loadPosterAssets().then(setAssets);
  }, [request]);

  useEffect(() => {
    if (!request) return;
    setPosterTheme(theme);
    setSavedPath("");
    setCaption("");
    if (request.kind === "trend") {
      setMetric(TREND_SHARE_METRICS[request.metric] ? request.metric : "steps");
      setFrom(request.from ?? defaultRange.from);
      setTo(request.to ?? defaultRange.to);
    } else if (request.kind === "heatmap") {
      setMetric(HEATMAP_METRICS[request.metric as keyof typeof HEATMAP_METRICS] ? request.metric : "steps");
      setScope(request.scope || "rolling");
    }
  }, [request, theme, defaultRange.from, defaultRange.to]);

  const isHeatmap = request?.kind === "heatmap";
  const canvasW = isHeatmap ? 1600 : 1080;
  const canvasH = isHeatmap ? 1000 : request?.kind === "trend" ? 1440 : 1350;

  useEffect(() => {
    if (!request || !dashboard || !canvasRef.current || !assets) return;
    const t = POSTER_TOKENS[posterTheme];
    const wordmark = assets.wordmarks[posterTheme] ?? null;
    if (request.kind === "trend") {
      const activeFrom = from || request.from || defaultRange.from;
      const activeTo = to || request.to || defaultRange.to;
      const ok =
        Boolean(activeFrom && activeTo && activeFrom <= activeTo) &&
        drawTrendPoster(canvasRef.current, dashboard, metric, activeFrom, activeTo, caption.trim(), t, wordmark);
      setHasContent(ok);
    } else if (request.kind === "route") {
      drawRoutePoster(canvasRef.current, request.workout, request.route, caption.trim(), t, wordmark);
      setHasContent(true);
    } else if (request.kind === "heatmap") {
      setHasContent(drawHeatmapPoster(canvasRef.current, dashboard, metric, scope, caption.trim(), t, wordmark));
    }
  }, [request, dashboard, posterTheme, metric, from, to, scope, caption, assets, canvasW, canvasH, defaultRange.from, defaultRange.to]);

  if (!request || !dashboard) return null;

  const title =
    request.kind === "route"
      ? "分享路线手记（1080×1350）"
      : request.kind === "heatmap"
      ? "分享年度手记（1600×1000）"
      : "分享阶段手记（1080×1440）";

  const suggestedFileName =
    request.kind === "route"
      ? `KeepPace-路线-${request.workout.date}.png`
      : request.kind === "heatmap"
      ? `KeepPace-年度热力图-${
          (HEATMAP_METRICS as Record<string, { name: string }>)[metric]?.name ?? metric
        }-${scope === "rolling" ? "近一年" : scope}.png`
      : `KeepPace-${TREND_SHARE_METRICS[metric]?.name ?? metric}-${from}-${to}.png`;

  const handleSave = async () => {
    if (!canvasRef.current || !hasContent) return;
    setSaving(true);
    try {
      const dataUrl = canvasRef.current.toDataURL("image/png");
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, "");
      if (isTauriRuntime()) {
        const [path] = await paceApi.saveShareImage(suggestedFileName, base64);
        setSavedPath(path);
        onToast("手记海报已保存");
      } else {
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = suggestedFileName;
        a.click();
        onToast("已下载 PNG 海报");
      }
    } catch (e) {
      onToast(`保存失败：${String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    if (!canvasRef.current || !hasContent) return;
    setCopying(true);
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
        throw new Error("当前环境不支持直接复制图片，请点击「保存 PNG 海报」。");
      }
      const blob = await new Promise<Blob | null>((resolve) =>
        canvasRef.current!.toBlob(resolve, "image/png"),
      );
      if (!blob) throw new Error("无法生成 PNG 图片");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      onToast("已复制海报到剪贴板，可直接粘贴分享");
    } catch (e) {
      onToast(e instanceof Error ? e.message : "复制失败，请保存 PNG 图片");
    } finally {
      setCopying(false);
    }
  };

  const themeField = (
    <div className="ks-field">
      <label>海报质感</label>
      <div className="ks-seg">
        <button
          type="button"
          className={`ks-seg-btn ${posterTheme === "light" ? "is-active" : ""}`}
          style={{ flex: 1 }}
          onClick={() => setPosterTheme("light")}
        >
          纸本浅色
        </button>
        <button
          type="button"
          className={`ks-seg-btn ${posterTheme === "dark" ? "is-active" : ""}`}
          style={{ flex: 1 }}
          onClick={() => setPosterTheme("dark")}
        >
          林间夜读
        </button>
      </div>
    </div>
  );

  return (
    <FocusSheet
      open={Boolean(request)}
      onClose={onClose}
      variant={isMobile ? "bottom" : "modal"}
      maxWidth={isHeatmap ? 740 : 580}
    >
      <div
        style={{
          padding: isMobile ? 0 : 20,
          display: "flex",
          flexDirection: "column",
          gap: 14,
          overflowY: "auto",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <div>
            <div className="ks-sync-title" style={{ fontSize: 15 }}>
              {title}
            </div>
            <div className="ks-sync-muted">森系手记海报 · 纸本浅色 / 林间夜读两种质感</div>
          </div>
          <button type="button" className="ks-tool-btn" onClick={onClose} aria-label="关闭">
            <X size={17} />
          </button>
        </div>

        <div className="ks-sync-grid">
          {request.kind === "trend" && (
            <>
              <div className="ks-field">
                <label>展示指标</label>
                <select className="ks-input" value={metric} onChange={(e) => setMetric(e.target.value)}>
                  {Object.entries(TREND_SHARE_METRICS).map(([k, info]) => (
                    <option key={k} value={k}>
                      {info.name}
                    </option>
                  ))}
                </select>
              </div>
              {themeField}
              <div className="ks-field">
                <label>开始日期</label>
                <input type="date" className="ks-input" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div className="ks-field">
                <label>结束日期</label>
                <input type="date" className="ks-input" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            </>
          )}

          {request.kind === "heatmap" && (
            <>
              <div className="ks-field">
                <label>热力图指标</label>
                <select className="ks-input" value={metric} onChange={(e) => setMetric(e.target.value)}>
                  {Object.values(HEATMAP_METRICS as Record<string, { key: string; name: string }>).map((info) => (
                    <option key={info.key} value={info.key}>
                      {info.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="ks-field">
                <label>时间范围</label>
                <select className="ks-input" value={scope} onChange={(e) => setScope(e.target.value)}>
                  <option value="rolling">近一年</option>
                  {years.map((y) => (
                    <option key={y} value={String(y)}>
                      {y} 年
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="ks-field" style={request.kind === "trend" ? { gridColumn: "1 / -1" } : undefined}>
            <label>写一句感想（选填）</label>
            <input
              className="ks-input"
              maxLength={28}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder={
                request.kind === "route"
                  ? "比如：江风刚好，第五公里最轻快"
                  : request.kind === "heatmap"
                  ? "比如：把坚持写进每一天"
                  : "比如：把午休留给散步"
              }
            />
          </div>

          {request.kind !== "trend" && themeField}
        </div>

        {/* Single mounted canvas so switching states never clears pixels */}
        <canvas
          ref={canvasRef}
          width={canvasW}
          height={canvasH}
          hidden={!hasContent}
          style={{
            width: isHeatmap ? "100%" : "min(100%, 306px)",
            height: "auto",
            margin: "0 auto",
            borderRadius: 14,
            border: "1px solid var(--ks-border)",
            boxShadow: "var(--ks-shadow-card)",
          }}
        />
        {!hasContent && (
          <div className="pace-empty">
            {request.kind === "trend" && from > to ? "请选择有效的起止日期。" : "这段时间没有该项指标的记录。"}
          </div>
        )}

        {savedPath && (
          <div className="ks-sync-muted ks-mono" style={{ wordBreak: "break-all" }}>
            已保存：{savedPath}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
          {savedPath && isTauriRuntime() && !isMobile && (
            <button type="button" className="ks-btn" onClick={() => void paceApi.openShareFolder()}>
              <FolderOpen size={14} /> 打开所在文件夹
            </button>
          )}
          <button type="button" className="ks-btn" disabled={!hasContent || copying} onClick={() => void handleCopy()}>
            <Copy size={14} /> {copying ? "复制中…" : "复制图片"}
          </button>
          <button
            type="button"
            className="ks-btn ks-btn-primary"
            disabled={!hasContent || saving || !assets}
            onClick={() => void handleSave()}
          >
            <Save size={14} /> {saving ? "保存中…" : "保存 PNG 海报"}
          </button>
        </div>
      </div>
    </FocusSheet>
  );
}
