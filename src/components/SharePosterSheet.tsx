import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, FolderOpen, Save, X } from "lucide-react";
import type { ResolvedTheme, SuitePalette } from "@keep-suite/tokens";
import { FocusSheet } from "@keep-suite/ui";
import { workoutDisplay } from "../../public/assistant.js";
import { availableHeatmapYears, buildHeatmapGrid, HEATMAP_METRICS } from "../../public/heatmap.js";
import { formatPace } from "../../public/pace.js";
import { routeGeometry } from "../../public/route-geometry.js";
import { posterStory, posterTrend, shareReadings } from "../../public/trend-image.js";
import { isTauriRuntime, paceApi } from "../api";
import type { HealthDashboard, RouteData, ShareRequest, WorkoutRecord } from "../types";
import { fmtClock, METRIC_INFO, valueText } from "../utils/format";

export interface SharePosterSheetProps {
  request: ShareRequest | null;
  dashboard: HealthDashboard | null;
  defaultRange: { from: string; to: string };
  theme: ResolvedTheme;
  palette: SuitePalette;
  isMobile: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
}

interface PosterThemeTokens {
  bg0: string;
  bg1: string;
  bg2: string;
  hero0: string;
  hero1: string;
  hero2: string;
  cardBg: string;
  cardBorder: string;
  ink: string;
  ink2: string;
  muted: string;
  accent: string;
  accentSoft: string;
  accentGlow: string;
  gridLine: string;
  gold: string;
  heat: string[];
}

function getPosterTokens(theme: ResolvedTheme, palette: SuitePalette): PosterThemeTokens {
  const dark = theme === "dark";
  const accents: Record<
    SuitePalette,
    {
      lightAccent: string;
      darkAccent: string;
      lightHero: [string, string, string];
      darkHero: [string, string, string];
      lightBg: [string, string, string];
      darkBg: [string, string, string];
      lightHeat: string[];
      darkHeat: string[];
    }
  > = {
    sage: {
      lightAccent: "#3d7a55",
      darkAccent: "#79b886",
      lightHero: ["#1b3f30", "#265341", "#336850"],
      darkHero: ["#0f2419", "#153022", "#0c1b14"],
      lightBg: ["#f5f8f2", "#eef4ea", "#fafbf7"],
      darkBg: ["#09100c", "#0e1712", "#070c09"],
      lightHeat: ["#e7ede2", "#cfe4ca", "#96c493", "#579468", "#2d6245"],
      darkHeat: ["rgba(173,214,184,0.10)", "rgba(121,184,134,0.28)", "rgba(121,184,134,0.52)", "rgba(121,184,134,0.78)", "#a7dfb3"],
    },
    emerald: {
      lightAccent: "#0d9488",
      darkAccent: "#2dd4bf",
      lightHero: ["#0c3d38", "#0f544e", "#146b63"],
      darkHero: ["#072220", "#0a2e2b", "#09181d"],
      lightBg: ["#f2f9f7", "#e8f4f1", "#f8fcfb"],
      darkBg: ["#060e10", "#0b1619", "#060b0e"],
      lightHeat: ["#e4efed", "#c2e8e1", "#7fd0c2", "#31ab98", "#0d7c71"],
      darkHeat: ["rgba(153,246,228,0.10)", "rgba(45,212,191,0.28)", "rgba(45,212,191,0.52)", "rgba(45,212,191,0.78)", "#5eead4"],
    },
    cobalt: {
      lightAccent: "#4f46e5",
      darkAccent: "#818cf8",
      lightHero: ["#1e225c", "#2b3280", "#294899"],
      darkHero: ["#111536", "#161d4a", "#0d162c"],
      lightBg: ["#f3f5fc", "#eaeeFA", "#f8f9fd"],
      darkBg: ["#070a14", "#0c1121", "#060911"],
      lightHeat: ["#e6eaf5", "#cfd8fc", "#9eabfa", "#646df0", "#4138c7"],
      darkHeat: ["rgba(165,180,252,0.10)", "rgba(129,140,248,0.28)", "rgba(129,140,248,0.52)", "rgba(129,140,248,0.78)", "#a5b4fc"],
    },
    warm: {
      lightAccent: "#b45309",
      darkAccent: "#f59e0b",
      lightHero: ["#4a2a0d", "#6a3a10", "#844a16"],
      darkHero: ["#24160a", "#311e0e", "#17100a"],
      lightBg: ["#f9f5ee", "#f3ebde", "#fcf9f3"],
      darkBg: ["#0d0a07", "#14100b", "#0a0806"],
      lightHeat: ["#eee7db", "#fbe2be", "#f2bc75", "#d98229", "#a84c0b"],
      darkHeat: ["rgba(246,194,120,0.10)", "rgba(245,158,11,0.28)", "rgba(245,158,11,0.52)", "rgba(245,158,11,0.78)", "#fcd34d"],
    },
  };

  const p = accents[palette] ?? accents.sage;
  return {
    bg0: dark ? p.darkBg[0] : p.lightBg[0],
    bg1: dark ? p.darkBg[1] : p.lightBg[1],
    bg2: dark ? p.darkBg[2] : p.lightBg[2],
    hero0: dark ? p.darkHero[0] : p.lightHero[0],
    hero1: dark ? p.darkHero[1] : p.lightHero[1],
    hero2: dark ? p.darkHero[2] : p.lightHero[2],
    cardBg: dark ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0.90)",
    cardBorder: dark ? "rgba(255,255,255,0.10)" : "rgba(15,23,42,0.08)",
    ink: dark ? "#f2f7f3" : "#182b22",
    ink2: dark ? "#c3d2c7" : "#445a4e",
    muted: dark ? "#7d9384" : "#6f8276",
    accent: dark ? p.darkAccent : p.lightAccent,
    accentSoft: dark ? "rgba(255,255,255,0.07)" : "rgba(61,122,85,0.09)",
    accentGlow: dark ? "rgba(121,184,134,0.22)" : "rgba(255,255,255,0.16)",
    gridLine: dark ? "rgba(255,255,255,0.08)" : "rgba(24,43,34,0.08)",
    gold: dark ? "#e5b878" : "#d9a25f",
    heat: dark ? p.darkHeat : p.lightHeat,
  };
}

const SANS = '"SF Pro Display", "Segoe UI Variable", "PingFang SC", "Microsoft YaHei", sans-serif';
const SERIF = 'Georgia, "Songti SC", "Noto Serif SC", SimSun, serif';
const DAY_MS = 86400000;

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

function drawHeroBackdrop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  t: PosterThemeTokens,
  photo: HTMLImageElement | null,
) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();

  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, t.hero0);
  grad.addColorStop(0.55, t.hero1);
  grad.addColorStop(1, t.hero2);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  if (photo) {
    ctx.globalAlpha = 0.24;
    const scale = Math.max(w / photo.width, h / photo.height);
    const dw = photo.width * scale;
    const dh = photo.height * scale;
    ctx.drawImage(photo, x + (w - dw) / 2, y + (h - dh) * 0.4, dw, dh);
    ctx.globalAlpha = 1;
    const veil = ctx.createLinearGradient(x, y + h, x + w, y);
    veil.addColorStop(0, `${t.hero0}e6`);
    veil.addColorStop(0.65, `${t.hero1}a6`);
    veil.addColorStop(1, `${t.hero2}80`);
    ctx.fillStyle = veil;
    ctx.fillRect(x, y, w, h);
  }

  // Keep-Suite ambient light orbs & delicate topographic rings
  const orb1 = ctx.createRadialGradient(x + w * 0.86, y + h * 0.16, 4, x + w * 0.86, y + h * 0.16, w * 0.42);
  orb1.addColorStop(0, t.accentGlow);
  orb1.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = orb1;
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath();
    ctx.arc(x + w * 0.9, y + h * 0.14, 52 * i, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  bg: string,
  fg: string,
) {
  ctx.font = `600 11.5px ${SANS}`;
  const tw = ctx.measureText(label).width;
  const pw = tw + 22;
  const ph = 24;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, pw, ph, 12);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = "left";
  ctx.fillText(label, x + 11, y + 16);
}

function drawCaptionBlock(
  ctx: CanvasRenderingContext2D,
  caption: string,
  x: number,
  y: number,
  maxW: number,
  t: PosterThemeTokens,
) {
  if (!caption) return;
  ctx.fillStyle = t.gold;
  ctx.beginPath();
  ctx.roundRect(x, y, 3, 30, 2);
  ctx.fill();
  ctx.font = `500 16px ${SERIF}`;
  ctx.fillStyle = t.ink;
  ctx.textAlign = "left";
  ctx.fillText(caption, x + 14, y + 21, maxW - 14);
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

function drawTrendPoster(
  canvas: HTMLCanvasElement,
  dashboard: HealthDashboard,
  metric: string,
  from: string,
  to: string,
  caption: string,
  t: PosterThemeTokens,
  photo: HTMLImageElement | null,
) {
  const readings = shareReadings(dashboard, metric, from, to) as Array<{ date: string; value: number }>;
  if (!readings.length) return false;
  const info = TREND_SHARE_METRICS[metric] ?? METRIC_INFO.steps;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return false;
  ctx.setTransform(2, 0, 0, 2, 0, 0);

  const W = 540;
  const H = 675;
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, t.bg0);
  bg.addColorStop(0.55, t.bg1);
  bg.addColorStop(1, t.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const story = posterStory(readings, metric, info, dashboard.preferences.stepsGoal) as {
    lead: string;
    value: number;
    unit: string;
    story: string;
    note: string;
    label: string;
  };
  const figure = valueText(story.value, metric === "sleep" || metric === "rhr" ? 1 : 2);

  // Hero card
  drawHeroBackdrop(ctx, 28, 28, W - 56, 250, 22, t, photo);
  drawPill(ctx, `知律 · KeepPace · ${info.name}手记`, 52, 52, "rgba(255,255,255,0.14)", "#f5faf6");

  ctx.fillStyle = "rgba(245,250,246,0.82)";
  ctx.font = `500 18px ${SERIF}`;
  ctx.textAlign = "left";
  ctx.fillText(story.lead, 52, 134, W - 104);

  ctx.fillStyle = "#ffffff";
  ctx.font = `700 66px ${SERIF}`;
  const figW = Math.min(350, ctx.measureText(figure).width);
  ctx.fillText(figure, 50, 214, 350);

  ctx.fillStyle = "rgba(255,255,255,0.86)";
  ctx.font = `600 19px ${SANS}`;
  ctx.fillText(story.unit, 62 + figW, 212);

  const period = (from === to ? from : `${from}  —  ${to}`).replaceAll("-", ".");
  ctx.fillStyle = "rgba(255,255,255,0.68)";
  ctx.font = `500 12px ${SANS}`;
  ctx.fillText(period, 52, 254);

  // Narrative story
  ctx.fillStyle = t.ink;
  ctx.font = `600 20px ${SERIF}`;
  ctx.textAlign = "left";
  ctx.fillText(story.story, 32, 322, W - 64);

  // Trend chart card
  const cardX = 28;
  const cardY = 348;
  const cardW = W - 56;
  const cardH = caption ? 210 : 244;
  ctx.fillStyle = t.cardBg;
  ctx.strokeStyle = t.cardBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = t.ink;
  ctx.font = `600 13.5px ${SANS}`;
  ctx.fillText(`${info.name}趋势 · ${info.unit}`, cardX + 20, cardY + 28);
  ctx.fillStyle = t.muted;
  ctx.font = `500 12.5px ${SANS}`;
  ctx.textAlign = "right";
  ctx.fillText(story.note, cardX + cardW - 20, cardY + 28);

  const trend = posterTrend(readings, from) as {
    points: Array<{ day: number; value: number; gapBefore?: boolean }>;
  };
  const pts = trend.points;
  const minVal = Math.min(...pts.map((p) => p.value));
  const maxVal = Math.max(...pts.map((p) => p.value));
  const pad = Math.max((maxVal - minVal) * 0.16, metric === "weight" || metric === "walking" ? 0.1 : 1);
  const tick = 10 ** Math.floor(Math.log10(pad));
  const low = Math.max(0, Math.floor((minVal - pad) / tick) * tick);
  const high = Math.ceil((maxVal + pad) / tick) * tick;
  const span = (Date.parse(to) - Date.parse(from)) / DAY_MS;

  const left = cardX + 64;
  const right = cardX + cardW - 22;
  const top = cardY + 52;
  const bottom = cardY + cardH - 36;
  const x = (d: number) => (span ? left + ((right - left) * d) / span : (left + right) / 2);
  const y = (v: number) => bottom - ((v - low) / Math.max(0.001, high - low)) * (bottom - top);

  for (const bound of [high, (high + low) / 2, low]) {
    ctx.fillStyle = t.gridLine;
    ctx.fillRect(left, y(bound), right - left, 0.7);
    ctx.fillStyle = t.muted;
    ctx.font = `500 11px ${SANS}`;
    ctx.textAlign = "right";
    ctx.fillText(valueText(bound, metric === "weight" ? 1 : 0), left - 10, y(bound) + 4, 48);
  }

  const xy: Array<[number, number]> = pts.map((p) => [x(p.day), y(p.value)]);
  if (xy.length > 1) {
    const spans = cubicSpans(xy, Boolean(pts[1]?.gapBefore), Boolean(pts.at(-1)?.gapBefore));
    const solid = new Path2D();
    const dashed = new Path2D();
    let prevPath: Path2D | null = null;
    spans.forEach((seg, i) => {
      const target = pts[i + 1].gapBefore ? dashed : solid;
      if (target !== prevPath) target.moveTo(xy[i][0], xy[i][1]);
      target.bezierCurveTo(seg[0], seg[1], seg[2], seg[3], seg[4], seg[5]);
      prevPath = target;
    });

    ctx.strokeStyle = t.accent;
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke(solid);

    ctx.setLineDash([4, 4]);
    ctx.globalAlpha = 0.6;
    ctx.stroke(dashed);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = t.accent;
  for (let i = 0; i < xy.length; i++) {
    if (xy.length > 1 && !pts[i].gapBefore && !pts[i + 1]?.gapBefore && i !== 0 && i !== xy.length - 1) continue;
    ctx.beginPath();
    ctx.arc(xy[i][0], xy[i][1], 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = t.muted;
  ctx.font = `500 11px ${SANS}`;
  ctx.textAlign = span ? "left" : "center";
  ctx.fillText(monthDay(from), span ? left : x(0), bottom + 20);
  if (span) {
    ctx.textAlign = "right";
    ctx.fillText(monthDay(to), right, bottom + 20);
  }

  if (caption) {
    drawCaptionBlock(ctx, caption, 32, 578, W - 64, t);
  }

  // Footer
  ctx.fillStyle = t.gridLine;
  ctx.fillRect(28, 628, W - 56, 1);
  ctx.fillStyle = t.muted;
  ctx.font = `500 12px ${SANS}`;
  ctx.textAlign = "left";
  ctx.fillText(`共 ${readings.length} 天记录 · Keep Suite`, 28, 654);
  ctx.fillStyle = t.ink;
  ctx.font = `700 14px ${SERIF}`;
  ctx.textAlign = "right";
  ctx.fillText("知律 · KeepPace", W - 28, 654);
  return true;
}

function drawRoutePoster(
  canvas: HTMLCanvasElement,
  record: WorkoutRecord,
  route: RouteData,
  caption: string,
  t: PosterThemeTokens,
  photo: HTMLImageElement | null,
) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  ctx.setTransform(2, 0, 0, 2, 0, 0);

  const W = 540;
  const H = 675;
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, t.bg0);
  bg.addColorStop(0.55, t.bg1);
  bg.addColorStop(1, t.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const { title } = workoutDisplay(record) as { title: string };
  const distKm =
    typeof record.distanceKm === "number" && record.distanceKm > 0
      ? record.distanceKm
      : route.distanceMeters && route.distanceMeters > 0
      ? route.distanceMeters / 1000
      : null;

  drawHeroBackdrop(ctx, 28, 28, W - 56, 206, 22, t, photo);
  drawPill(
    ctx,
    `知律 · 运动路线手记 · ${record.date.replaceAll("-", ".")}`,
    50,
    48,
    "rgba(255,255,255,0.14)",
    "#f5faf6",
  );

  ctx.fillStyle = "rgba(245,250,246,0.9)";
  ctx.font = `600 22px ${SERIF}`;
  ctx.textAlign = "left";
  ctx.fillText(title, 50, 114, W - 100);

  if (distKm !== null) {
    const fig = valueText(distKm, 2);
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 66px ${SERIF}`;
    const fw = Math.min(320, ctx.measureText(fig).width);
    ctx.fillText(fig, 48, 192, 320);
    ctx.fillStyle = "rgba(255,255,255,0.84)";
    ctx.font = `600 20px ${SANS}`;
    ctx.fillText("km", 60 + fw, 190);
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 44px ${SERIF}`;
    const secs = record.activeSeconds ?? record.elapsedSeconds ?? 0;
    const mins = Math.round(secs / 60);
    ctx.fillText(`${mins} 分钟`, 48, 186);
  }

  // Cartographic route panel
  const mapX = 28;
  const mapY = 252;
  const mapW = W - 56;
  const mapH = caption ? 222 : 258;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(mapX, mapY, mapW, mapH, 18);
  ctx.fillStyle = t.cardBg;
  ctx.fill();
  ctx.clip();

  // Grid
  ctx.strokeStyle = t.gridLine;
  ctx.lineWidth = 0.7;
  for (let gx = mapX + 34; gx < mapX + mapW; gx += 34) {
    ctx.beginPath();
    ctx.moveTo(gx, mapY);
    ctx.lineTo(gx, mapY + mapH);
    ctx.stroke();
  }
  for (let gy = mapY + 34; gy < mapY + mapH; gy += 34) {
    ctx.beginPath();
    ctx.moveTo(mapX, gy);
    ctx.lineTo(mapX + mapW, gy);
    ctx.stroke();
  }

  const geom = routeGeometry(route.points, mapW, mapH) as {
    positions: Array<{ x: number; y: number }>;
    paths: Array<Array<{ x: number; y: number }>>;
    scaleMeters: number;
    scalePixels: number;
  };

  for (const seg of geom.paths) {
    if (seg.length < 2) continue;
    ctx.beginPath();
    seg.forEach((p, idx) =>
      idx === 0 ? ctx.moveTo(mapX + p.x, mapY + p.y) : ctx.lineTo(mapX + p.x, mapY + p.y),
    );
    ctx.strokeStyle = t.accentGlow;
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();

    ctx.strokeStyle = t.accent;
    ctx.lineWidth = 3.4;
    ctx.stroke();
  }

  const start = geom.positions[0];
  const end = geom.positions.at(-1);
  if (start && end) {
    for (const [pt, fill, glyph] of [
      [start, "#3d7a55", "起"],
      [end, "#c97a4b", "终"],
    ] as const) {
      ctx.beginPath();
      ctx.arc(mapX + pt.x, mapY + pt.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 8.5px ${SANS}`;
      ctx.textAlign = "center";
      ctx.fillText(glyph, mapX + pt.x, mapY + pt.y + 3);
    }
  }

  // Scale bar & North mark
  const sx = mapX + 18;
  const sy = mapY + mapH - 18;
  ctx.strokeStyle = t.muted;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 4);
  ctx.lineTo(sx, sy);
  ctx.lineTo(sx + geom.scalePixels, sy);
  ctx.lineTo(sx + geom.scalePixels, sy - 4);
  ctx.stroke();
  ctx.fillStyle = t.muted;
  ctx.font = `500 10px ${SANS}`;
  ctx.textAlign = "left";
  ctx.fillText(
    geom.scaleMeters >= 1000
      ? `${valueText(geom.scaleMeters / 1000, 1)} km`
      : `${valueText(geom.scaleMeters, 0)} m`,
    sx,
    sy - 7,
  );
  ctx.textAlign = "right";
  ctx.fillText("N ↑", mapX + mapW - 16, mapY + 22);
  ctx.restore();

  ctx.strokeStyle = t.cardBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(mapX, mapY, mapW, mapH, 18);
  ctx.stroke();

  // Metrics strip
  const statsY = mapY + mapH + 16;
  const secs = record.activeSeconds ?? record.elapsedSeconds;
  const durStr =
    typeof secs === "number" && secs > 0
      ? secs >= 3600
        ? `${Math.floor(secs / 3600)}h ${Math.round((secs % 3600) / 60)}m`
        : Math.round(secs % 60) === 0
        ? `${Math.floor(secs / 60)} 分钟`
        : `${Math.floor(secs / 60)}分${Math.round(secs % 60)}秒`
      : "—";

  const cols: Array<[string, string]> = [
    ["有效时长", durStr],
    [
      "平均配速",
      record.averagePaceSecondsPerKm && record.averagePaceSecondsPerKm > 0
        ? `${formatPace(record.averagePaceSecondsPerKm)} /km`
        : "—",
    ],
    [
      "平均心率",
      typeof record.averageHeartRate === "number"
        ? `${Math.round(record.averageHeartRate)} bpm`
        : typeof record.calories === "number"
        ? `${Math.round(record.calories)} kcal`
        : "—",
    ],
  ];

  const colW = (W - 56 - 20) / 3;
  cols.forEach(([label, val], idx) => {
    const cx = 28 + idx * (colW + 10);
    ctx.fillStyle = t.cardBg;
    ctx.strokeStyle = t.cardBorder;
    ctx.beginPath();
    ctx.roundRect(cx, statsY, colW, 66, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = t.muted;
    ctx.font = `500 11px ${SANS}`;
    ctx.textAlign = "left";
    ctx.fillText(label, cx + 14, statsY + 24);
    ctx.fillStyle = t.ink;
    ctx.font = `700 18px ${SERIF}`;
    ctx.fillText(val, cx + 14, statsY + 50, colW - 24);
  });

  if (caption) {
    drawCaptionBlock(ctx, caption, 32, 578, W - 64, t);
  }

  ctx.fillStyle = t.gridLine;
  ctx.fillRect(28, 628, W - 56, 1);
  ctx.fillStyle = t.muted;
  ctx.font = `500 12px ${SANS}`;
  ctx.textAlign = "left";
  ctx.fillText(`${fmtClock(record.start)} – ${fmtClock(record.end)} · Keep Suite`, 28, 654);
  ctx.fillStyle = t.ink;
  ctx.font = `700 14px ${SERIF}`;
  ctx.textAlign = "right";
  ctx.fillText("知律 · KeepPace", W - 28, 654);
}

function drawHeatmapPoster(
  canvas: HTMLCanvasElement,
  dashboard: HealthDashboard,
  metric: string,
  scope: string,
  caption: string,
  t: PosterThemeTokens,
  photo: HTMLImageElement | null,
) {
  const grid = buildHeatmapGrid(dashboard, metric, scope) as unknown as {
    metric: string;
    scope: string;
    scopeLabel: string;
    startDate: string;
    endDate: string;
    info: {
      name: string;
      description: string;
      heroLead: string;
      formatTotal: (v: number) => { number: string; unit: string };
      formatAvg: (v: number) => string;
      formatValue: (v: number) => string;
    };
    weeks: Array<Array<{ inRange: boolean; level: number }>>;
    months: Array<{ weekIndex: number; label: string }>;
    stats: {
      recordedDays: number;
      activeDays: number;
      total: number;
      average: number | null;
      maxDay: { date: string; value: number } | null;
      longestStreak: number;
    };
  };
  if (!grid.stats.recordedDays) return false;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return false;
  ctx.setTransform(2, 0, 0, 2, 0, 0);

  const W = 800;
  const H = 500;
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, t.bg0);
  bg.addColorStop(0.55, t.bg1);
  bg.addColorStop(1, t.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const { info, stats } = grid;
  const period = `${grid.startDate.replaceAll("-", ".")}  —  ${grid.endDate.replaceAll("-", ".")}`;
  const isSleep = grid.metric === "sleep";
  const heroFigure = isSleep
    ? valueText((stats.average ?? 0) / 60, 1)
    : info.formatTotal(stats.total).number;
  const heroUnit = isSleep ? "小时" : info.formatTotal(stats.total).unit;

  // Hero Banner
  drawHeroBackdrop(ctx, 28, 22, W - 56, 134, 20, t, photo);
  drawPill(ctx, `知律 · 年度热力图 · ${grid.scopeLabel}`, 50, 40, "rgba(255,255,255,0.14)", "#f5faf6");

  ctx.fillStyle = "#ffffff";
  ctx.font = `700 30px ${SERIF}`;
  ctx.textAlign = "left";
  ctx.fillText(`我的年度${info.name}`, 50, 108, 380);
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = `500 12px ${SANS}`;
  ctx.fillText(period, 50, 134);

  ctx.fillStyle = "rgba(255,255,255,0.78)";
  ctx.font = `500 12.5px ${SANS}`;
  ctx.textAlign = "right";
  ctx.fillText(info.heroLead, W - 50, 62, 260);

  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.font = `600 16px ${SANS}`;
  const unitW = Math.min(80, ctx.measureText(heroUnit).width);
  ctx.fillText(heroUnit, W - 50, 124);

  ctx.fillStyle = "#ffffff";
  ctx.font = `700 50px ${SERIF}`;
  ctx.fillText(heroFigure, W - 58 - unitW, 126, 310);

  // Heatmap Card
  const cardX = 28;
  const cardY = 172;
  const cardW = W - 56;
  const cardH = 166;
  ctx.fillStyle = t.cardBg;
  ctx.strokeStyle = t.cardBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 16);
  ctx.fill();
  ctx.stroke();

  const cols = Math.max(1, grid.weeks.length);
  const gridX = 68;
  const gridY = 204;
  const maxGridW = cardX + cardW - 18 - gridX;
  const step = Math.min(12.6, maxGridW / cols);
  const gap = Math.max(1.8, step * 0.2);
  const cellSize = step - gap;
  const radius = Math.min(2.6, cellSize * 0.26);

  ctx.fillStyle = t.muted;
  ctx.font = `500 10px ${SANS}`;
  ctx.textAlign = "left";
  for (const m of grid.months) {
    ctx.fillText(m.label, gridX + m.weekIndex * step, gridY - 9, 40);
  }
  ctx.textAlign = "right";
  for (const [row, label] of [
    [0, "一"],
    [2, "三"],
    [4, "五"],
  ] as const) {
    ctx.fillText(label, gridX - 10, gridY + row * step + cellSize * 0.82, 20);
  }

  grid.weeks.forEach((week, col) => {
    week.forEach((cell, row) => {
      if (!cell.inRange) return;
      ctx.fillStyle = t.heat[Math.max(0, Math.min(4, cell.level))] ?? t.heat[0];
      ctx.beginPath();
      ctx.roundRect(gridX + col * step, gridY + row * step, cellSize, cellSize, radius);
      ctx.fill();
    });
  });

  // Legend
  const legendY = cardY + cardH - 16;
  ctx.fillStyle = t.muted;
  ctx.font = `500 11px ${SANS}`;
  ctx.textAlign = "left";
  ctx.fillText(`${info.description} · 活跃 ${stats.activeDays} 天`, cardX + 18, legendY, 440);

  const sw = 9.5;
  const sg = 3.5;
  const rightEdge = cardX + cardW - 18;
  ctx.textAlign = "right";
  ctx.fillText("高", rightEdge, legendY);
  const swEnd = rightEdge - 16;
  t.heat.forEach((fill, idx) => {
    const sx = swEnd - (t.heat.length - idx) * (sw + sg);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(sx, legendY - 8.5, sw, sw, 2.2);
    ctx.fill();
  });
  ctx.fillStyle = t.muted;
  ctx.fillText("低", swEnd - t.heat.length * (sw + sg) - 5, legendY);

  // 4 Stat Cards
  const statsY = 352;
  const statCols: Array<[string, string, string]> = [
    ["记录天数", `${stats.recordedDays} 天`, `活跃 ${stats.activeDays} 天`],
    ["日均", stats.average !== null ? info.formatAvg(stats.average) : "—", "按已记录日期统计"],
    [
      "单日最高",
      stats.maxDay ? info.formatValue(stats.maxDay.value) : "—",
      stats.maxDay ? monthDay(stats.maxDay.date) : "—",
    ],
    ["最长连续", `${stats.longestStreak} 天`, "连续活跃天数"],
  ];
  const statW = (W - 56 - 30) / 4;
  statCols.forEach(([label, val, sub], idx) => {
    const sx = 28 + idx * (statW + 10);
    ctx.fillStyle = t.cardBg;
    ctx.strokeStyle = t.cardBorder;
    ctx.beginPath();
    ctx.roundRect(sx, statsY, statW, caption ? 66 : 82, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = t.muted;
    ctx.font = `500 10.5px ${SANS}`;
    ctx.textAlign = "left";
    ctx.fillText(label, sx + 14, statsY + 20, statW - 24);
    ctx.fillStyle = t.ink;
    ctx.font = `700 18px ${SERIF}`;
    ctx.fillText(val, sx + 14, statsY + 44, statW - 24);
    if (!caption) {
      ctx.fillStyle = t.muted;
      ctx.font = `500 10px ${SANS}`;
      ctx.fillText(sub, sx + 14, statsY + 64, statW - 24);
    }
  });

  if (caption) {
    ctx.fillStyle = t.gold;
    ctx.beginPath();
    ctx.roundRect(28, 428, 3, 20, 2);
    ctx.fill();
    ctx.fillStyle = t.ink;
    ctx.font = `500 14px ${SERIF}`;
    ctx.textAlign = "left";
    ctx.fillText(caption, 40, 443, W - 70);
  }

  // Footer
  ctx.fillStyle = t.gridLine;
  ctx.fillRect(28, 462, W - 56, 1);
  ctx.fillStyle = t.muted;
  ctx.font = `500 11.5px ${SANS}`;
  ctx.textAlign = "left";
  ctx.fillText(`共 ${stats.recordedDays} 天记录 · Keep Suite`, 28, 484);
  ctx.fillStyle = t.ink;
  ctx.font = `700 14px ${SERIF}`;
  ctx.textAlign = "right";
  ctx.fillText("知律 · KeepPace", W - 28, 484);
  return true;
}

let cachedPhotoPromise: Promise<HTMLImageElement | null> | null = null;
function loadPosterLandscape(): Promise<HTMLImageElement | null> {
  if (!cachedPhotoPromise) {
    const img = new Image();
    img.src = "/share-landscape.webp";
    cachedPhotoPromise = img
      .decode()
      .then(() => img)
      .catch(() => null);
  }
  return cachedPhotoPromise;
}

export function SharePosterSheet({
  request,
  dashboard,
  defaultRange,
  theme,
  palette,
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
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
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
    void loadPosterLandscape().then(setPhoto);
  }, []);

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
  const canvasH = isHeatmap ? 1000 : 1350;

  useEffect(() => {
    if (!request || !dashboard || !canvasRef.current) return;
    const t = getPosterTokens(posterTheme, palette);
    if (request.kind === "trend") {
      const activeFrom = from || request.from || defaultRange.from;
      const activeTo = to || request.to || defaultRange.to;
      const ok =
        Boolean(activeFrom && activeTo && activeFrom <= activeTo) &&
        drawTrendPoster(
          canvasRef.current,
          dashboard,
          metric,
          activeFrom,
          activeTo,
          caption.trim(),
          t,
          photo,
        );
      setHasContent(ok);
    } else if (request.kind === "route") {
      drawRoutePoster(canvasRef.current, request.workout, request.route, caption.trim(), t, photo);
      setHasContent(true);
    } else if (request.kind === "heatmap") {
      const ok = drawHeatmapPoster(
        canvasRef.current,
        dashboard,
        metric,
        scope,
        caption.trim(),
        t,
        photo,
      );
      setHasContent(ok);
    }
  }, [request, dashboard, posterTheme, palette, metric, from, to, scope, caption, photo, canvasW, canvasH, defaultRange.from, defaultRange.to]);

  if (!request || !dashboard) return null;

  const title =
    request.kind === "route"
      ? "分享路线手记（1080×1350）"
      : request.kind === "heatmap"
      ? "分享年度热力图（1600×1000）"
      : "分享阶段手记（1080×1350）";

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
            <div className="ks-sync-muted">
              知系 Keep Suite 风格海报 · 可自由切换玉瓷浅色 / 曜石深色质感
            </div>
          </div>
          <button type="button" className="ks-tool-btn" onClick={onClose} aria-label="关闭">
            <X size={17} />
          </button>
        </div>

        {/* Controls */}
        <div className="ks-sync-grid">
          {request.kind === "trend" && (
            <>
              <div className="ks-field">
                <label>展示指标</label>
                <select
                  className="ks-input"
                  value={metric}
                  onChange={(e) => setMetric(e.target.value)}
                >
                  {Object.entries(TREND_SHARE_METRICS).map(([k, info]) => (
                    <option key={k} value={k}>
                      {info.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="ks-field">
                <label>海报质感</label>
                <div className="ks-seg">
                  <button
                    type="button"
                    className={`ks-seg-btn ${posterTheme === "light" ? "is-active" : ""}`}
                    style={{ flex: 1 }}
                    onClick={() => setPosterTheme("light")}
                  >
                    玉瓷浅色
                  </button>
                  <button
                    type="button"
                    className={`ks-seg-btn ${posterTheme === "dark" ? "is-active" : ""}`}
                    style={{ flex: 1 }}
                    onClick={() => setPosterTheme("dark")}
                  >
                    曜石深色
                  </button>
                </div>
              </div>
              <div className="ks-field">
                <label>开始日期</label>
                <input
                  type="date"
                  className="ks-input"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </div>
              <div className="ks-field">
                <label>结束日期</label>
                <input
                  type="date"
                  className="ks-input"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </div>
            </>
          )}

          {request.kind === "heatmap" && (
            <>
              <div className="ks-field">
                <label>热力图指标</label>
                <select
                  className="ks-input"
                  value={metric}
                  onChange={(e) => setMetric(e.target.value)}
                >
                  {Object.values(HEATMAP_METRICS as Record<string, { key: string; name: string }>).map(
                    (info) => (
                      <option key={info.key} value={info.key}>
                        {info.name}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div className="ks-field">
                <label>时间范围</label>
                <select
                  className="ks-input"
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                >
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
              maxLength={36}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder={
                request.kind === "route"
                  ? "比如：傍晚的微风刚刚好"
                  : request.kind === "heatmap"
                  ? "比如：把坚持写进每一天"
                  : "比如：把午休留给散步"
              }
            />
          </div>

          {request.kind !== "trend" && (
            <div className="ks-field">
              <label>海报质感</label>
              <div className="ks-seg">
                <button
                  type="button"
                  className={`ks-seg-btn ${posterTheme === "light" ? "is-active" : ""}`}
                  style={{ flex: 1 }}
                  onClick={() => setPosterTheme("light")}
                >
                  玉瓷浅色
                </button>
                <button
                  type="button"
                  className={`ks-seg-btn ${posterTheme === "dark" ? "is-active" : ""}`}
                  style={{ flex: 1 }}
                  onClick={() => setPosterTheme("dark")}
                >
                  曜石深色
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Canvas preview — single mounted canvas so switching states never clears pixels */}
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
            {request.kind === "trend" && from > to
              ? "请选择有效的起止日期。"
              : "这段时间没有该项指标的记录。"}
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
          <button
            type="button"
            className="ks-btn"
            disabled={!hasContent || copying}
            onClick={() => void handleCopy()}
          >
            <Copy size={14} /> {copying ? "复制中…" : "复制图片"}
          </button>
          <button
            type="button"
            className="ks-btn ks-btn-primary"
            disabled={!hasContent || saving}
            onClick={() => void handleSave()}
          >
            <Save size={14} /> {saving ? "保存中…" : "保存 PNG 海报"}
          </button>
        </div>
      </div>
    </FocusSheet>
  );
}
