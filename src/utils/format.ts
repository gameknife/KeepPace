import { formatPace } from "../../public/pace.js";
import type { MetricKey } from "../types";

export const RANGE_PRESETS = [7, 30, 90] as const;
export const MAX_RANGE_DAYS = 365;
export const AUTO_SYNC_INTERVAL_MS = 30 * 60 * 1000;

export interface MetricMeta {
  key: MetricKey;
  name: string;
  shortName: string;
  unit: string;
  color: "green" | "purple" | "orange" | "blue";
}

export const METRIC_INFO: Record<MetricKey, MetricMeta> = {
  steps: { key: "steps", name: "步数", shortName: "步数", unit: "步", color: "green" },
  sleep: { key: "sleep", name: "主睡眠", shortName: "主睡眠", unit: "分钟", color: "purple" },
  rhr: { key: "rhr", name: "静息心率", shortName: "静息心率", unit: "次/分", color: "orange" },
  hrv: { key: "hrv", name: "心率变异性", shortName: "HRV", unit: "毫秒", color: "blue" },
};

export const STROKE_NAMES: Record<string, string> = {
  FREESTYLE: "自由泳",
  BACKSTROKE: "仰泳",
  BREASTSTROKE: "蛙泳",
  BUTTERFLY: "蝶泳",
  MIXED: "混合泳",
  KICKBOARD: "打腿板",
  UNKNOWN: "未识别",
};

// Colours resolve through the theme (app.css --pace-stage-*), so the paper palette can mute them.
export const SLEEP_STAGE_META = {
  DEEP: { name: "深睡", color: "var(--pace-stage-deep, #5e4c96)" },
  LIGHT: { name: "浅睡", color: "var(--pace-stage-light, #8876be)" },
  REM: { name: "快速眼动", color: "var(--pace-stage-rem, #b6a7dd)" },
  AWAKE: { name: "清醒", color: "var(--pace-stage-awake, #d9a96c)" },
} as const;

export const HR_ZONE_META = [
  { key: "LIGHT", workoutKey: "lightTime", label: "轻度", color: "#9ec497" },
  { key: "MODERATE", workoutKey: "moderateTime", label: "中等", color: "#68a674" },
  { key: "VIGOROUS", workoutKey: "vigorousTime", label: "高强度", color: "#d99b52" },
  { key: "PEAK", workoutKey: "peakTime", label: "峰值", color: "#d66853" },
] as const;

export function valid(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function average(values: Array<number | null | undefined>): number | null {
  const nums = values.filter(valid);
  return nums.length ? nums.reduce((s, v) => s + v, 0) / nums.length : null;
}

export function sumPresent(values: Array<number | null | undefined>): number | null {
  const nums = values.filter(valid);
  return nums.length ? nums.reduce((s, v) => s + v, 0) : null;
}

export function valueText(value: number | null | undefined, decimals = 0): string {
  return valid(value)
    ? value.toLocaleString("zh-CN", { maximumFractionDigits: decimals })
    : "—";
}

export function fmtDurationCompact(minutes?: number | null): string {
  if (!valid(minutes)) return "—";
  const rounded = Math.round(minutes);
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

export function durationText(minutes?: number | null): string {
  if (!valid(minutes)) return "—";
  const rounded = Math.round(minutes);
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return h ? `${h}小时${String(m).padStart(2, "0")}分` : `${m}分钟`;
}

export function secondsText(seconds?: number | null): string {
  if (!valid(seconds)) return "—";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const r = total % 60;
  return `${h ? `${h}小时` : ""}${m || !h ? `${m}分` : ""}${r ? `${r}秒` : ""}`;
}

export function paceText(secondsPerKm?: number | null): string {
  if (!valid(secondsPerKm) || secondsPerKm <= 0) return "—";
  return `${formatPace(secondsPerKm)} /km`;
}

export function fmtClock(iso?: string): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Singapore",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date(iso));
  } catch {
    return "—";
  }
}

export function fmtRouteTime(iso?: string): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Singapore",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).format(new Date(iso));
  } catch {
    return "—";
  }
}

export function fmtDateOnly(iso?: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Singapore",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function dateLabel(
  date: string,
  options: Intl.DateTimeFormatOptions = { month: "long", day: "numeric" },
): string {
  if (!date) return "—";
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      ...options,
      timeZone: "Asia/Singapore",
    }).format(new Date(`${date}T12:00:00+08:00`));
  } catch {
    return date;
  }
}

export function shiftDate(date: string, delta: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + delta * 86400000).toISOString().slice(0, 10);
}

export function weekdayShort(date: string): string {
  if (!date) return "";
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Singapore",
      weekday: "short",
    })
      .format(new Date(`${date}T12:00:00+08:00`))
      .replace("周", "");
  } catch {
    return "";
  }
}
