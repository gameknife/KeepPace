import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Footprints,
  Heart,
  MapPin,
  Moon,
  RefreshCw,
  Scale,
  Share2,
  Sun,
  Watch,
} from "lucide-react";
import {
  applySuiteAppearance,
  loadSuiteAppearance,
  saveSuiteAppearance,
  watchSystemTheme,
  type ResolvedTheme,
  type SuiteAppearance,
} from "@keep-suite/tokens";
import {
  BrandLockup,
  MobileHeader,
  OverlayTitlebar,
  UpdatePrompt,
  UtilityCluster,
  useCosSync,
} from "@keep-suite/ui";
import {
  computeBmi,
  dailyBriefing,
  relativeSyncText,
  TAG_META,
  workoutDisplay,
  workoutTypeLabel,
} from "../public/assistant.js";
import {
  availableHeatmapYears,
  buildHeatmapGrid,
  HEATMAP_METRIC_KEYS,
  HEATMAP_METRICS,
} from "../public/heatmap.js";
import { formatPace } from "../public/pace.js";
import {
  isMobileViewport,
  isTauriRuntime,
  paceApi,
  paceCosSyncApi,
  paceWindowActions, paceUpdateApi,
} from "./api";
import { SettingsModal } from "./components/SettingsModal";
import { SharePosterSheet } from "./components/SharePosterSheet";
import { WorkoutRouteSheet } from "./components/WorkoutRouteSheet";
import type {
  HealthDashboard,
  HealthDay,
  HealthPreferences,
  MapTone,
  PaceView,
  RouteData,
  WorkoutRecord,
} from "./types";

const APPEARANCE_KEY = "keeppace.appearance.v1";
const MAP_TONE_KEY = "keeppace.mapTone.v1";

function fmtDuration(minutes?: number | null): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return "—";
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

function fmtClock(iso?: string): string {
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

function weekdayShort(date: string): string {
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

function Sparkline({ values, color = "var(--ks-accent)" }: { values: number[]; color?: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const pts = values
    .map((v, i) => {
      const x = 2 + (i / (values.length - 1)) * 86;
      const y = 26 - ((v - min) / span) * 22;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg viewBox="0 0 90 30" style={{ width: 84, height: 28, display: "block" }}>
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function App() {
  // Default palette for 知律 KeepPace: Sage Botanical Green (森系苔绿)
  const [appearance, setAppearance] = useState<SuiteAppearance>(() =>
    loadSuiteAppearance(APPEARANCE_KEY, "sage", "system"),
  );
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    applySuiteAppearance(appearance),
  );
  const [isMobile, setIsMobile] = useState<boolean>(isMobileViewport);
  const [collapsed, setCollapsed] = useState(false);
  const [privacyMasked, setPrivacyMasked] = useState(false);
  const [view, setView] = useState<PaceView>("today");
  const [mapTone, setMapTone] = useState<MapTone>(() => {
    const saved = window.localStorage.getItem(MAP_TONE_KEY);
    return saved === "minimal" || saved === "original" || saved === "night" ? saved : "sage";
  });

  const [dashboard, setDashboard] = useState<HealthDashboard | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [heatmapMetric, setHeatmapMetric] = useState<string>("steps");
  const [heatmapScope, setHeatmapScope] = useState<string>("rolling");
  const [workoutFilter, setWorkoutFilter] = useState<string>("all");
  const [onlyGps, setOnlyGps] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [fitbitBusy, setFitbitBusy] = useState(false);
  const [toast, setToast] = useState("");

  const [activeWorkout, setActiveWorkout] = useState<WorkoutRecord | null>(null);
  const [routeData, setRouteData] = useState<RouteData | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsCat, setSettingsCat] = useState<"display" | "sync" | "health">("display");

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2600);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia?.("(max-width: 760px)");
    const onResize = () => setIsMobile(isMobileViewport());
    mq?.addEventListener("change", onResize);
    return () => mq?.removeEventListener("change", onResize);
  }, []);

  useEffect(() => {
    const resolved = applySuiteAppearance(appearance);
    setResolvedTheme(resolved);
    saveSuiteAppearance(APPEARANCE_KEY, appearance);
    if (appearance.themeMode === "system") {
      return watchSystemTheme((next) => {
        setResolvedTheme(next);
        applySuiteAppearance({ ...appearance, themeMode: next });
      });
    }
    return undefined;
  }, [appearance]);

  const loadData = useCallback(async () => {
    try {
      const data = await paceApi.loadDashboard();
      setDashboard(data);
      setSelectedDate((prev) => prev || data.days.at(-1)?.date || data.today);
    } catch (e) {
      showToast(`读取健康数据失败：${String(e)}`);
    }
  }, [showToast]);

  const cosSync = useCosSync({
    api: paceCosSyncApi,
    onDataRefreshed: () => {
      void loadData();
    },
    onOpenSettings: () => {
      setSettingsCat("sync");
      setSettingsOpen(true);
    },
  });

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedDay: HealthDay = useMemo(() => {
    if (!dashboard) return { date: selectedDate };
    return dashboard.days.find((d) => d.date === selectedDate) ?? { date: selectedDate };
  }, [dashboard, selectedDate]);

  const selectedNote = useMemo(() => {
    if (!dashboard) return { date: selectedDate, text: "", tags: [] as string[] };
    return (
      dashboard.notes.find((n) => n.date === selectedDate) ?? {
        date: selectedDate,
        text: "",
        tags: [] as string[],
      }
    );
  }, [dashboard, selectedDate]);

  useEffect(() => {
    setNoteDraft(selectedNote.text || "");
  }, [selectedNote.date, selectedNote.text]);

  const recentDays = useMemo(() => {
    if (!dashboard) return [];
    const count = isMobile ? 6 : 7;
    return dashboard.days.slice(-count);
  }, [dashboard, isMobile]);

  const briefing = useMemo(() => {
    if (!dashboard || !selectedDate) return { headline: "正在打开知律健康空间…", subline: "" };
    return dailyBriefing(dashboard, selectedDate);
  }, [dashboard, selectedDate]);

  const heatmap = useMemo(() => {
    if (!dashboard) return null;
    return buildHeatmapGrid(dashboard, heatmapMetric, heatmapScope);
  }, [dashboard, heatmapMetric, heatmapScope]);

  const heatmapYears = useMemo(
    () => (dashboard ? availableHeatmapYears(dashboard) : []),
    [dashboard],
  );

  const handleToggleTag = async (tag: string) => {
    if (!selectedDate) return;
    const nextTags = selectedNote.tags.includes(tag)
      ? selectedNote.tags.filter((t) => t !== tag)
      : [...selectedNote.tags, tag];
    try {
      const saved = await paceApi.saveNote({
        date: selectedDate,
        text: noteDraft,
        tags: nextTags,
      });
      setDashboard((prev) => {
        if (!prev) return prev;
        const others = prev.notes.filter((n) => n.date !== saved.date);
        return { ...prev, notes: [...others, saved] };
      });
      cosSync.markLocalMutation();
    } catch (e) {
      showToast(`保存标签失败：${String(e)}`);
    }
  };

  const handleSaveNote = async () => {
    if (!selectedDate) return;
    try {
      const saved = await paceApi.saveNote({
        date: selectedDate,
        text: noteDraft.trim(),
        tags: selectedNote.tags,
      });
      setDashboard((prev) => {
        if (!prev) return prev;
        const others = prev.notes.filter((n) => n.date !== saved.date);
        return { ...prev, notes: [...others, saved] };
      });
      cosSync.markLocalMutation();
      showToast("手记已写入 health.sqlite 并排队推送至 keeppace-sync");
    } catch (e) {
      showToast(`保存手记失败：${String(e)}`);
    }
  };

  const handleFitbitSync = (reconnect = false) => {
    if (!isTauriRuntime()) {
      showToast("请在桌面客户端中同步 Fitbit");
      return;
    }
    try {
      setFitbitBusy(true);
      paceApi.startFitbitSync(reconnect ? "login" : "fetch", 90);
      showToast(reconnect ? "正在打开 Google Health 授权…" : "正在从 Fitbit 拉取最新数据…");
      const poll = window.setInterval(() => {
        const st = paceApi.getFitbitSyncState();
        if (!st.running) {
          window.clearInterval(poll);
          setFitbitBusy(false);
          void loadData().then(() => {
            if (st.error) {
              showToast(`Fitbit 同步异常：${st.error}`);
            } else {
              cosSync.markLocalMutation();
              showToast("Fitbit 同步完成，已准备推送至 keeppace-sync");
            }
          });
        }
      }, 1200);
    } catch (e) {
      setFitbitBusy(false);
      showToast(String(e));
    }
  };

  const openWorkoutRoute = async (w: WorkoutRecord, refresh = false) => {
    setActiveWorkout(w);
    setRouteData(null);
    setRouteError("");
    setRouteLoading(true);
    try {
      const route = await paceApi.loadWorkoutRoute(w.id, refresh);
      setRouteData(route);
    } catch (e) {
      setRouteError(e instanceof Error ? e.message : String(e));
    } finally {
      setRouteLoading(false);
    }
  };

  const handleSavePreferences = async (prefs: HealthPreferences, nextTone: MapTone) => {
    const saved = await paceApi.savePreferences(prefs);
    setMapTone(nextTone);
    window.localStorage.setItem(MAP_TONE_KEY, nextTone);
    setDashboard((prev) => (prev ? { ...prev, preferences: saved } : prev));
    cosSync.markLocalMutation();
    showToast("健康目标与偏好已保存");
  };

  const mask = (v: string, placeholder = "••••") => (privacyMasked ? placeholder : v);

  const stepsGoal = dashboard?.preferences.stepsGoal ?? 10000;
  const stepsPct =
    typeof selectedDay.steps === "number"
      ? Math.min(100, Math.round((selectedDay.steps / Math.max(1, stepsGoal)) * 100))
      : 0;

  const last14 = (dashboard?.days ?? []).slice(-14);
  const stepsSpark = last14.map((d) => d.steps).filter((v): v is number => typeof v === "number");
  const sleepSpark = last14.map((d) => d.sleep).filter((v): v is number => typeof v === "number");
  const rhrSpark = last14.map((d) => d.rhr).filter((v): v is number => typeof v === "number");
  const hrvSpark = last14.map((d) => d.hrv).filter((v): v is number => typeof v === "number");

  const workouts = dashboard?.workouts ?? [];
  const filteredWorkouts = useMemo(() => {
    return workouts.filter((w) => {
      const typeOk = workoutFilter === "all" || w.type === workoutFilter;
      const gpsOk =
        !onlyGps || w.hasGps === true || (dashboard?.cachedRouteIds ?? []).includes(w.id);
      return typeOk && gpsOk;
    });
  }, [workouts, workoutFilter, onlyGps, dashboard?.cachedRouteIds]);

  const workoutTypes = useMemo(() => {
    const set = new Set<string>();
    for (const w of workouts) set.add(w.type);
    return Array.from(set);
  }, [workouts]);

  const latestSleep = useMemo(() => {
    const list = dashboard?.sleep ?? [];
    const forDay = list.find((s) => s.date === selectedDate && s.isMain !== false);
    return forDay ?? list.at(-1) ?? null;
  }, [dashboard?.sleep, selectedDate]);

  const latestWeight = dashboard?.weights.at(-1) ?? null;
  const bmi = computeBmi(latestWeight?.kg ?? null, dashboard?.latestHeightCm ?? null);

  // Shared content views rendered cleanly across Desktop & Android Mobile
  const renderViewContent = () => {
    if (!dashboard) {
      return (
        <div className="pace-card" style={{ textAlign: "center", padding: "48px 16px", color: "var(--ks-muted)" }}>
          正在读取本地健康手记…
        </div>
      );
    }

    if (view === "today") {
      const weeks = heatmap?.weeks ?? [];
      const visibleWeeks = isMobile ? weeks.slice(-12) : weeks;
      return (
        <>
          {/* Warm Briefing Header */}
          <div className="pace-heading">
            <div>
              <div className="pace-heading-date">
                {selectedDate} · 周{weekdayShort(selectedDate)}
              </div>
              <h1 style={isMobile ? { fontSize: 19 } : undefined}>{briefing.headline}</h1>
              {briefing.subline && <p>{briefing.subline}</p>}
            </div>

            {!isMobile ? (
              <div className="pace-heading-actions">
                <button type="button" className="ks-btn" onClick={() => setShareOpen(true)}>
                  <Share2 size={14} /> 分享手记
                </button>
                <button
                  type="button"
                  className="ks-btn ks-btn-primary"
                  disabled={fitbitBusy}
                  onClick={() => handleFitbitSync(!dashboard.connected)}
                >
                  <RefreshCw size={14} className={fitbitBusy ? "ks-spin" : ""} />
                  {dashboard.connected ? "同步 Fitbit" : "连接 Fitbit"}
                </button>
              </div>
            ) : (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  padding: "3px 9px",
                  borderRadius: 999,
                  background: "var(--ks-surface-subtle)",
                  border: "1px solid var(--ks-border)",
                  color: "var(--ks-muted)",
                }}
              >
                {cosSync.status?.configured ? "Fitbit → COS 已同步" : "本机健康手记"}
              </span>
            )}
          </div>

          {/* Interactive 6-Day (Mobile) / 7-Day (Desktop) Rhythm Strip */}
          <div className={isMobile ? "pace-mobile-days" : "pace-day-strip"}>
            {recentDays.map((day) => {
              const active = day.date === selectedDate;
              const hasData = typeof day.steps === "number" || typeof day.sleep === "number";
              return (
                <button
                  key={day.date}
                  type="button"
                  className={`pace-day-pill ${active ? "is-active" : ""}`}
                  onClick={() => setSelectedDate(day.date)}
                >
                  <span style={{ fontSize: 10.5, opacity: 0.78 }}>
                    {day.date === dashboard.today ? "今" : weekdayShort(day.date)}
                  </span>
                  <strong className="ks-tnum" style={{ fontSize: isMobile ? 13 : 16 }}>
                    {day.date.slice(8)}
                  </strong>
                  <span className={`pace-day-dot ${hasData ? "has-data" : ""}`} />
                </button>
              );
            })}
          </div>

          {/* 4 Core Vital Cards (2x2 on Mobile, 4-col on Desktop) */}
          <div className={isMobile ? "pace-mobile-vitals" : "pace-metrics-grid"}>
            <div className="pace-card">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 11.5, color: "var(--ks-muted)" }}>
                <span>今日步数</span>
                <Footprints size={14} />
              </div>
              <div className="pace-metric-val ks-tnum">
                {mask(selectedDay.steps != null ? Math.round(selectedDay.steps).toLocaleString() : "—")}
              </div>
              <div className="pace-progress-track">
                <div className="pace-progress-fill" style={{ width: `${stepsPct}%` }} />
              </div>
              <div style={{ marginTop: 6, fontSize: 10.5, color: "var(--ks-muted)" }}>
                目标 {stepsGoal.toLocaleString()} · {stepsPct}%
              </div>
            </div>

            <div className="pace-card">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 11.5, color: "var(--ks-muted)" }}>
                <span>昨晚主睡眠</span>
                <Moon size={14} />
              </div>
              <div className="pace-metric-val ks-tnum">
                {mask(fmtDuration(selectedDay.sleep), "•• ••")}
              </div>
              {!isMobile && (
                <div style={{ marginTop: 8 }}>
                  <Sparkline values={sleepSpark} color="var(--ks-accent-2)" />
                </div>
              )}
              <div style={{ marginTop: 4, fontSize: 10.5, color: "var(--ks-muted)" }}>
                目标 {(dashboard.preferences.sleepGoal / 60).toFixed(1)} 小时
              </div>
            </div>

            <div className="pace-card">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 11.5, color: "var(--ks-muted)" }}>
                <span>静息心率</span>
                <Heart size={14} />
              </div>
              <div className="pace-metric-val ks-tnum">
                {mask(selectedDay.rhr != null ? String(Math.round(selectedDay.rhr)) : "—", "••")}
                <small>bpm</small>
              </div>
              <div style={{ marginTop: 8 }}>
                <Sparkline values={rhrSpark} color="#e07a5f" />
              </div>
            </div>

            <div className="pace-card">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 11.5, color: "var(--ks-muted)" }}>
                <span>心率变异性 HRV</span>
                <Activity size={14} />
              </div>
              <div className="pace-metric-val ks-tnum">
                {mask(selectedDay.hrv != null ? String(Math.round(selectedDay.hrv)) : "—", "••")}
                <small>ms</small>
              </div>
              <div style={{ marginTop: 8 }}>
                <Sparkline values={hrvSpark.length >= 2 ? hrvSpark : stepsSpark} color="var(--ks-accent)" />
              </div>
            </div>
          </div>

          {/* Desktop Annual Heatmap (Mobile shows compact 12-week heatmap in Trends tab) */}
          {!isMobile && visibleWeeks.length > 0 && (
            <div className="pace-card">
              <div className="pace-card-head">
                <div>
                  <h2 className="pace-card-title">年度健康热力图</h2>
                  <div className="ks-sync-muted">
                    活跃 {heatmap?.stats.activeDays ?? 0} 天 · 最长连续 {heatmap?.stats.longestStreak ?? 0} 天 · 点击任意日期回看当日记录
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <div className="ks-seg">
                    {HEATMAP_METRIC_KEYS.slice(0, 4).map((k) => {
                      const metricMeta = (HEATMAP_METRICS as Record<string, { shortName?: string; name?: string }>)[k];
                      return (
                        <button
                          key={k}
                          type="button"
                          className={`ks-seg-btn ${heatmapMetric === k ? "is-active" : ""}`}
                          onClick={() => setHeatmapMetric(k)}
                        >
                          {metricMeta?.shortName ?? metricMeta?.name ?? k}
                        </button>
                      );
                    })}
                  </div>
                  <select
                    className="ks-input"
                    style={{ width: "auto", height: 30, fontSize: 11.5 }}
                    value={heatmapScope}
                    onChange={(e) => setHeatmapScope(e.target.value)}
                  >
                    <option value="rolling">近 52 周</option>
                    {heatmapYears.map((y) => (
                      <option key={y} value={String(y)}>
                        {y} 年
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="pace-heatmap-grid">
                {visibleWeeks.map((week, wIdx) =>
                  week.map((cell, dIdx) => (
                    <button
                      key={`${wIdx}-${dIdx}`}
                      type="button"
                      className={`pace-heat-cell ${cell && cell.level > 0 ? `lv-${Math.min(4, cell.level)}` : ""}`}
                      title={cell ? `${cell.date}: ${cell.value ?? "无记录"}` : ""}
                      onClick={() => cell && setSelectedDate(cell.date)}
                    />
                  )),
                )}
              </div>
            </div>
          )}

          {/* Zero-Friction Lifestyle Tag Check-in + Quick Note & Recent Workout */}
          <div className={isMobile ? "pace-workout-list" : "pace-two-col"}>
            <div className="pace-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="pace-card-head" style={{ marginBottom: 0 }}>
                <h2 className="pace-card-title">生活打卡与随手手记</h2>
                <span className="ks-sync-muted">自动写本机并同步 COS</span>
              </div>
              <div className="pace-tag-row">
                {Object.entries(TAG_META).map(([key, meta]) => {
                  const active = selectedNote.tags.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`pace-tag-btn ${active ? "is-active" : ""}`}
                      onClick={() => void handleToggleTag(key)}
                    >
                      {active ? "✓ " : ""}
                      {meta.icon} {meta.label}
                    </button>
                  );
                })}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSaveNote();
                }}
                style={{ display: "flex", gap: 8 }}
              >
                <input
                  className="ks-input"
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="记一句今天的感受、运动或饮食…"
                />
                <button type="submit" className="ks-btn ks-btn-primary" style={{ flexShrink: 0 }}>
                  记一句
                </button>
              </form>
            </div>

            <div className="pace-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="pace-card-head" style={{ marginBottom: 0 }}>
                <h2 className="pace-card-title">近期运动与足迹</h2>
                <button
                  type="button"
                  className="ks-btn"
                  style={{ height: 26, fontSize: 11, padding: "0 8px" }}
                  onClick={() => setView("workouts")}
                >
                  全部 →
                </button>
              </div>
              {workouts.slice(0, 3).map((w) => {
                const disp = workoutDisplay(w);
                const hasRoute = w.hasGps || dashboard.cachedRouteIds.includes(w.id);
                return (
                  <button
                    key={w.id}
                    type="button"
                    className="pace-workout-row"
                    onClick={() => void openWorkoutRoute(w)}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 650 }}>{disp.title}</div>
                      <div className="ks-sync-muted ks-tnum" style={{ marginTop: 2 }}>
                        {w.date}
                        {w.distanceKm ? ` · ${w.distanceKm.toFixed(2)} km` : ""}
                        {w.averagePaceSecondsPerKm ? ` · ${formatPace(w.averagePaceSecondsPerKm)}/km` : ""}
                      </div>
                    </div>
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div className="ks-tnum" style={{ fontSize: 12, fontWeight: 650, color: "var(--ks-accent-text)" }}>
                        {w.averageHeartRate ? `${Math.round(w.averageHeartRate)} bpm` : "—"}
                      </div>
                      <div className="ks-sync-muted" style={{ fontSize: 10.5 }}>
                        {hasRoute ? "看轨迹 →" : "详情 →"}
                      </div>
                    </div>
                  </button>
                );
              })}
              {workouts.length === 0 && (
                <div className="ks-sync-muted" style={{ padding: "18px 0", textAlign: "center" }}>
                  暂无运动记录
                </div>
              )}
            </div>
          </div>
        </>
      );
    }

    if (view === "workouts") {
      const totalKm = filteredWorkouts.reduce((acc, w) => acc + (w.distanceKm ?? 0), 0);
      return (
        <>
          <div className="pace-heading">
            <div>
              <h1>运动与足迹</h1>
              <p>共 {filteredWorkouts.length} 次训练 · 累计 {totalKm.toFixed(1)} km · 点击任意卡片查看 GPS 轨迹回放</p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <select
                className="ks-input"
                style={{ width: "auto", height: 34 }}
                value={workoutFilter}
                onChange={(e) => setWorkoutFilter(e.target.value)}
              >
                <option value="all">全部类型</option>
                {workoutTypes.map((t) => (
                  <option key={t} value={t}>
                    {workoutTypeLabel(t)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={`ks-btn ${onlyGps ? "ks-btn-primary" : ""}`}
                onClick={() => setOnlyGps((v) => !v)}
              >
                <MapPin size={13} /> 仅看有 GPS
              </button>
            </div>
          </div>

          <div className="pace-workout-list">
            {filteredWorkouts.slice(0, 40).map((w) => {
              const disp = workoutDisplay(w);
              const mins = w.activeSeconds ? Math.round(w.activeSeconds / 60) : null;
              return (
                <button
                  key={w.id}
                  type="button"
                  className="pace-card pace-card-interactive"
                  style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, textAlign: "left" }}
                  onClick={() => void openWorkoutRoute(w)}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700 }}>{disp.title}</div>
                    <div className="ks-sync-muted ks-tnum" style={{ marginTop: 4 }}>
                      {w.date}
                      {w.distanceKm ? ` · ${w.distanceKm.toFixed(2)} km` : ""}
                      {mins ? ` · ${mins} 分钟` : ""}
                      {w.averagePaceSecondsPerKm ? ` · 配速 ${formatPace(w.averagePaceSecondsPerKm)}/km` : ""}
                    </div>
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <div className="ks-tnum" style={{ fontSize: 13.5, fontWeight: 700, color: "var(--ks-accent-text)" }}>
                      {w.averageHeartRate ? `${Math.round(w.averageHeartRate)} bpm` : "—"}
                    </div>
                    <div className="ks-sync-muted">轨迹回放 →</div>
                  </div>
                </button>
              );
            })}
            {filteredWorkouts.length === 0 && (
              <div className="pace-card" style={{ textAlign: "center", color: "var(--ks-muted)" }}>
                当前筛选条件下暂无运动记录
              </div>
            )}
          </div>
        </>
      );
    }

    if (view === "sleep") {
      const stages = latestSleep?.stages;
      const deep = stages?.deep ?? 0;
      const light = stages?.light ?? 0;
      const rem = stages?.rem ?? 0;
      const totalStages = Math.max(1, deep + light + rem);
      const recentSleep = dashboard.days.slice(-7);
      return (
        <>
          <div className="pace-heading">
            <div>
              <h1>睡眠与恢复</h1>
              <p>主睡眠按醒来日期归属（UTC+8），不含日间小睡</p>
            </div>
          </div>

          <div className="pace-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 12 }}>
              <div>
                <div className="ks-sync-muted">最近一次主睡眠（{latestSleep?.date ?? "—"}）</div>
                <div className="pace-metric-val ks-tnum" style={{ fontSize: 30 }}>
                  {mask(fmtDuration(latestSleep?.minutes), "•• ••")}
                </div>
              </div>
              <div className="ks-mono ks-sync-muted" style={{ textAlign: "right" }}>
                <div>入睡 {fmtClock(latestSleep?.start)}</div>
                <div>醒来 {fmtClock(latestSleep?.end)}</div>
              </div>
            </div>

            {deep + light + rem > 0 && (
              <>
                <div className="pace-sleep-bar">
                  <div style={{ width: `${(deep / totalStages) * 100}%`, background: "var(--ks-accent)" }} title="深睡" />
                  <div style={{ width: `${(light / totalStages) * 100}%`, background: "var(--ks-accent-2)" }} title="核心睡眠" />
                  <div style={{ width: `${(rem / totalStages) * 100}%`, background: "#8b5cf6" }} title="REM" />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }} className="ks-tnum">
                  <div><span className="ks-sync-muted">深睡 </span><strong>{fmtDuration(deep)}</strong></div>
                  <div><span className="ks-sync-muted">核心 </span><strong>{fmtDuration(light)}</strong></div>
                  <div><span className="ks-sync-muted">REM </span><strong>{fmtDuration(rem)}</strong></div>
                </div>
              </>
            )}
          </div>

          <div className="pace-card">
            <h2 className="pace-card-title" style={{ marginBottom: 14 }}>近 7 日主睡眠节律</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 10, height: 140, alignItems: "end" }}>
              {recentSleep.map((d) => {
                const h = d.sleep ? Math.min(100, Math.round((d.sleep / 600) * 100)) : 4;
                return (
                  <div key={d.date} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, height: "100%", justifyContent: "end" }}>
                    <span className="ks-tnum ks-sync-muted" style={{ fontSize: 10 }}>
                      {d.sleep ? `${(d.sleep / 60).toFixed(1)}h` : "—"}
                    </span>
                    <div
                      style={{
                        width: "100%",
                        maxWidth: 34,
                        height: `${h}%`,
                        borderRadius: "8px 8px 3px 3px",
                        background: d.date === selectedDate ? "var(--ks-accent)" : "var(--ks-heat-2)",
                      }}
                    />
                    <span className="ks-sync-muted" style={{ fontSize: 11 }}>{weekdayShort(d.date)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      );
    }

    // Trends / Body View
    const mobileWeeks = (heatmap?.weeks ?? []).slice(-12);
    return (
      <>
        <div className="pace-heading">
          <div>
            <h1>身体与趋势</h1>
            <p>长期体重、BMI 与健康热力节律</p>
          </div>
          <button type="button" className="ks-btn" onClick={() => setShareOpen(true)}>
            <Share2 size={14} /> 生成手记海报
          </button>
        </div>

        <div className={isMobile ? "pace-mobile-vitals" : "pace-metrics-grid"}>
          <div className="pace-card">
            <div className="ks-sync-muted" style={{ display: "flex", justifyContent: "space-between" }}>
              <span>最近体重</span>
              <Scale size={14} />
            </div>
            <div className="pace-metric-val ks-tnum">
              {mask(latestWeight ? latestWeight.kg.toFixed(1) : "—", "••.•")}
              <small>kg</small>
            </div>
            <div className="ks-sync-muted" style={{ marginTop: 4 }}>{latestWeight?.date ?? "暂无记录"}</div>
          </div>
          <div className="pace-card">
            <div className="ks-sync-muted">BMI 指数</div>
            <div className="pace-metric-val ks-tnum">{bmi ? bmi.bmi.toFixed(1) : "—"}</div>
            <div className="ks-sync-muted" style={{ marginTop: 4 }}>{bmi ? bmi.category : "缺少身高数据"}</div>
          </div>
          <div className="pace-card">
            <div className="ks-sync-muted">目标体重</div>
            <div className="pace-metric-val ks-tnum">
              {dashboard.preferences.weightGoal ? dashboard.preferences.weightGoal.toFixed(1) : "—"}
              <small>kg</small>
            </div>
            <div className="ks-sync-muted" style={{ marginTop: 4 }}>可在设置中调整</div>
          </div>
          <div className="pace-card">
            <div className="ks-sync-muted">累计健康天数</div>
            <div className="pace-metric-val ks-tnum">{dashboard.days.length}</div>
            <div className="ks-sync-muted" style={{ marginTop: 4 }}>health.sqlite 本地归档</div>
          </div>
        </div>

        {mobileWeeks.length > 0 && (
          <div className="pace-card">
            <div className="pace-card-head">
              <h2 className="pace-card-title">{isMobile ? "近 12 周健康热力图" : "长期热力节律"}</h2>
              <div className="ks-seg">
                {HEATMAP_METRIC_KEYS.slice(0, 3).map((k) => {
                  const metricMeta = (HEATMAP_METRICS as Record<string, { shortName?: string; name?: string }>)[k];
                  return (
                    <button
                      key={k}
                      type="button"
                      className={`ks-seg-btn ${heatmapMetric === k ? "is-active" : ""}`}
                      onClick={() => setHeatmapMetric(k)}
                    >
                      {metricMeta?.shortName ?? metricMeta?.name ?? k}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="pace-heatmap-grid">
              {(isMobile ? mobileWeeks : heatmap?.weeks ?? []).map((week, wIdx) =>
                week.map((cell, dIdx) => (
                  <button
                    key={`${wIdx}-${dIdx}`}
                    type="button"
                    className={`pace-heat-cell ${cell && cell.level > 0 ? `lv-${Math.min(4, cell.level)}` : ""}`}
                    title={cell ? `${cell.date}: ${cell.value ?? "无记录"}` : ""}
                    onClick={() => {
                      if (cell) {
                        setSelectedDate(cell.date);
                        setView("today");
                      }
                    }}
                  />
                )),
              )}
            </div>
          </div>
        )}
      </>
    );
  };

  const navItems: Array<{ key: PaceView; label: string; mobileLabel: string; icon: typeof Sun }> = [
    { key: "today", label: "今天", mobileLabel: "今天", icon: Sun },
    { key: "workouts", label: "运动与足迹", mobileLabel: "运动", icon: Footprints },
    { key: "sleep", label: "睡眠与恢复", mobileLabel: "睡眠", icon: Moon },
    { key: "trends", label: "身体与趋势", mobileLabel: "趋势", icon: Activity },
  ];

  // =========================================================================
  // ANDROID MOBILE SHELL (Unified MobileHeader + Serene 4-Tab Bottom Bar)
  // =========================================================================
  if (isMobile) {
    return (
      <div className="pace-mobile-shell">
        <MobileHeader
          appId="keeppace"
          theme={resolvedTheme}
          syncState={cosSync.indicatorState}
          syncTitle={cosSync.indicatorTitle}
          onSyncClick={cosSync.handleQuickIndicatorClick}
          privacyMasked={privacyMasked}
          onTogglePrivacy={() => setPrivacyMasked((v) => !v)}
          onOpenSettings={() => {
            setSettingsCat("display");
            setSettingsOpen(true);
          }}
        />

        <main className="pace-mobile-body">{renderViewContent()}</main>

        {/* Serene 4-Tab Bottom Navigation — Zero redundant floating + CTA! */}
        <nav className="pace-mobile-nav" aria-label="移动端主导航">
          {navItems.map((item) => {
            const IconComp = item.icon;
            const active = view === item.key;
            return (
              <button
                key={item.key}
                type="button"
                className={`pace-mobile-tab ${active ? "is-active" : ""}`}
                onClick={() => setView(item.key)}
              >
                <IconComp size={18} strokeWidth={active ? 2.1 : 1.75} />
                <span>{item.mobileLabel}</span>
              </button>
            );
          })}
        </nav>

        <WorkoutRouteSheet
          workout={activeWorkout}
          route={routeData}
          loading={routeLoading}
          error={routeError}
          mapTone={mapTone}
          isMobile
          onRefreshRoute={() => activeWorkout && void openWorkoutRoute(activeWorkout, true)}
          onClose={() => setActiveWorkout(null)}
        />

        <SharePosterSheet
          open={shareOpen}
          days={dashboard?.days ?? []}
          theme={resolvedTheme}
          isMobile
          onClose={() => setShareOpen(false)}
          onToast={showToast}
        />

        {dashboard && (
          <SettingsModal
            open={settingsOpen}
            initialCategory={settingsCat}
            isMobile
            appearance={appearance}
            preferences={dashboard.preferences}
            mapTone={mapTone}
            connectedFitbit={dashboard.connected}
            sync={cosSync}
            onChangeAppearance={setAppearance}
            onSavePreferences={handleSavePreferences}
            onConnectFitbit={() => handleFitbitSync(true)}
            onClose={() => setSettingsOpen(false)}
          />
        )}

        {toast && <div className="pace-toast">{toast}</div>}
      </div>
    );
  }

  // =========================================================================
  // DESKTOP SHELL (Blank 34px Overlay Titlebar + Quiet 4-View Rail, NO CTA)
  // =========================================================================
  return (
    <div className={`pace-shell ${collapsed ? "is-collapsed" : ""}`}>
      {isTauriRuntime() && <OverlayTitlebar actions={paceWindowActions} />}
      {isTauriRuntime() && <UpdatePrompt api={paceUpdateApi} appName="知律" />}

      <aside className="pace-sidebar" aria-label="知律主导航">
        <div className="pace-sidebar-head">
          <BrandLockup
            appId="keeppace"
            theme={resolvedTheme}
            collapsed={collapsed}
            iconSize={34}
            wordmarkHeight={36}
          />
          {!collapsed && (
            <button
              type="button"
              className="ks-tool-btn"
              style={{ width: 28, height: 28 }}
              title="收起侧栏"
              onClick={() => setCollapsed(true)}
            >
              <ChevronLeft size={15} />
            </button>
          )}
        </div>

        {collapsed && (
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
            <button
              type="button"
              className="ks-tool-btn"
              style={{ width: 32, height: 32 }}
              title="展开侧栏"
              onClick={() => setCollapsed(false)}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        )}

        {/* Quiet 4-View Navigation — Deliberately NO forced redundant CTA button */}
        <nav className="pace-nav">
          {navItems.map((item) => {
            const IconComp = item.icon;
            const active = view === item.key;
            return (
              <button
                key={item.key}
                type="button"
                className={`pace-nav-btn ${active ? "is-active" : ""}`}
                title={item.label}
                onClick={() => setView(item.key)}
              >
                <IconComp size={16} strokeWidth={1.8} />
                {!collapsed && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="pace-sidebar-bottom">
          {!collapsed && (
            <button
              type="button"
              className="pace-device-card"
              onClick={() => handleFitbitSync(!dashboard?.connected)}
            >
              <Watch size={17} style={{ color: "var(--ks-accent-text)", flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 650, display: "flex", alignItems: "center", gap: 6 }}>
                  <span className={`pace-device-dot ${dashboard?.connected ? "" : "is-offline"}`} />
                  <span>Fitbit Air</span>
                </div>
                <div className="ks-sync-muted" style={{ fontSize: 10.5, marginTop: 2 }}>
                  {dashboard?.lastSync ? relativeSyncText(dashboard.lastSync) : "点击连接同步"}
                </div>
              </div>
            </button>
          )}

          <UtilityCluster
            className="pace-sidebar-tools"
            syncState={cosSync.indicatorState}
            syncTitle={cosSync.indicatorTitle}
            onSyncClick={cosSync.handleQuickIndicatorClick}
            theme={resolvedTheme}
            onToggleTheme={() =>
              setAppearance((prev) => ({
                ...prev,
                themeMode: resolvedTheme === "dark" ? "light" : "dark",
              }))
            }
            privacyMasked={privacyMasked}
            onTogglePrivacy={() => setPrivacyMasked((v) => !v)}
            onOpenSettings={() => {
              setSettingsCat("display");
              setSettingsOpen(true);
            }}
          />
        </div>
      </aside>

      <main className="pace-main">
        <div className="pace-inner">{renderViewContent()}</div>
      </main>

      <WorkoutRouteSheet
        workout={activeWorkout}
        route={routeData}
        loading={routeLoading}
        error={routeError}
        mapTone={mapTone}
        isMobile={false}
        onRefreshRoute={() => activeWorkout && void openWorkoutRoute(activeWorkout, true)}
        onClose={() => setActiveWorkout(null)}
      />

      <SharePosterSheet
        open={shareOpen}
        days={dashboard?.days ?? []}
        theme={resolvedTheme}
        isMobile={false}
        onClose={() => setShareOpen(false)}
        onToast={showToast}
      />

      {dashboard && (
        <SettingsModal
          open={settingsOpen}
          initialCategory={settingsCat}
          isMobile={false}
          appearance={appearance}
          preferences={dashboard.preferences}
          mapTone={mapTone}
          connectedFitbit={dashboard.connected}
          sync={cosSync}
          onChangeAppearance={setAppearance}
          onSavePreferences={handleSavePreferences}
          onConnectFitbit={() => handleFitbitSync(true)}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {toast && <div className="pace-toast">{toast}</div>}
    </div>
  );
}
