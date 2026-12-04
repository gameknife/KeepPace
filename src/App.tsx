import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Footprints,
  Heart,
  Info,
  MapPin,
  Moon,
  NotebookPen,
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
  chineseDateLabel,
  CoverPlate,
  MobileHeader,
  OverlayTitlebar,
  UpdatePrompt,
  UtilityCluster,
  useCosSync,
} from "@keep-suite/ui";
import {
  computeBaselines,
  dailyBriefing,
  recoveryAssessment,
  relativeSyncText,
  TAG_META,
  workoutDisplay,
} from "../public/assistant.js";
import { hasMetricReading } from "../public/heatmap.js";
import {
  isMobileViewport,
  isTauriRuntime,
  paceApi,
  paceCosSyncApi,
  paceWindowActions,
  paceUpdateApi,
  type ApiError,
} from "./api";
import { AnnualHeatmap } from "./components/AnnualHeatmap";
import { BodyTrendsView } from "./components/BodyTrendsView";
import { InsightsPanel } from "./components/InsightsPanel";
import { IntradayPanel } from "./components/IntradayPanel";
import { JournalListModal, NoteEditorModal } from "./components/JournalModals";
import { RangeToolbar } from "./components/RangeToolbar";
import { SettingsModal } from "./components/SettingsModal";
import { SharePosterSheet } from "./components/SharePosterSheet";
import { SleepView } from "./components/SleepView";
import { Sparkline, TrendPanel } from "./components/TrendChart";
import { WorkoutRouteSheet } from "./components/WorkoutRouteSheet";
import { WorkoutsView } from "./components/WorkoutsView";
import type {
  HealthDashboard,
  HealthDay,
  HealthNote,
  HealthPreferences,
  IntradayData,
  MapTone,
  MetricKey,
  PaceView,
  RangeChoice,
  RouteData,
  ShareRequest,
  SleepRecord,
  SwimData,
  WorkoutRecord,
} from "./types";
import {
  AUTO_SYNC_INTERVAL_MS,
  dateLabel,
  durationText,
  fmtClock,
  MAX_RANGE_DAYS,
  METRIC_INFO,
  RANGE_PRESETS,
  secondsText,
  shiftDate,
  SLEEP_STAGE_META,
  sumPresent,
  valid,
  valueText,
} from "./utils/format";

const APPEARANCE_KEY = "keeppace.appearance.v1";
const MAP_TONE_KEY = "keeppace.mapTone.v1";
const WORKOUT_LAYOUT_KEY = "keeppace.workoutLayout.v1";

function loadRangeState(view: PaceView): { choice: RangeChoice; custom: number } {
  const saved = window.localStorage.getItem(`keeppace.range.${view}`);
  const rawCustom = Number(window.localStorage.getItem(`keeppace.customDays.${view}`));
  const custom =
    Number.isInteger(rawCustom) && rawCustom >= 1 && rawCustom <= MAX_RANGE_DAYS ? rawCustom : 180;
  if (saved === "custom") return { choice: "custom", custom };
  const num = Number(saved);
  if ((RANGE_PRESETS as readonly number[]).includes(num)) {
    return { choice: num as 7 | 30 | 90, custom };
  }
  const defaultPreset: 7 | 30 | 90 = view === "trends" ? 90 : view === "workouts" ? 30 : 7;
  return { choice: defaultPreset, custom };
}

function parseHashView(): { view: PaceView; openJournal?: boolean } {
  const hash = window.location.hash.slice(1);
  if (hash === "activity" || hash === "workouts") return { view: "workouts" };
  if (hash === "sleep") return { view: "sleep" };
  if (hash === "body" || hash === "trends") return { view: "trends" };
  if (hash === "notes") return { view: "today", openJournal: true };
  return { view: "today" };
}

const METRIC_ICONS: Record<MetricKey, typeof Footprints> = {
  steps: Footprints,
  sleep: Moon,
  rhr: Heart,
  hrv: Activity,
};

const METRIC_COLORS: Record<MetricKey, string> = {
  steps: "var(--pace-metric-steps)",
  sleep: "var(--pace-metric-sleep)",
  rhr: "var(--pace-metric-rhr)",
  hrv: "var(--pace-metric-hrv)",
};

/** Cover eyebrow: Chinese-numeral date, with the year only when it is not this year. */
function coverDate(date: string, today: string): string {
  const label = chineseDateLabel(date);
  return date.slice(0, 4) === today.slice(0, 4) ? label : `${date.slice(0, 4)} · ${label}`;
}

const EMOJI_RE = /\p{Extended_Pictographic}\uFE0F?\s*/gu;

export function App() {
  const [appearance, setAppearance] = useState<SuiteAppearance>(() =>
    loadSuiteAppearance(APPEARANCE_KEY, "sage", "system"),
  );
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    applySuiteAppearance(appearance),
  );
  const [isMobile, setIsMobile] = useState<boolean>(isMobileViewport);
  const [collapsed, setCollapsed] = useState(false);
  const [privacyMasked, setPrivacyMasked] = useState(false);

  const initialHash = useMemo(() => parseHashView(), []);
  const [view, setView] = useState<PaceView>(initialHash.view);
  const [metric, setMetric] = useState<MetricKey>(initialHash.view === "sleep" ? "sleep" : "steps");

  const initialRange = useMemo(() => loadRangeState(initialHash.view), [initialHash.view]);
  const [rangeChoice, setRangeChoice] = useState<RangeChoice>(initialRange.choice);
  const [customDays, setCustomDays] = useState<number>(initialRange.custom);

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
  const [onlyDay, setOnlyDay] = useState(false);
  const [workoutLayout, setWorkoutLayout] = useState<"cards" | "table">(() =>
    window.localStorage.getItem(WORKOUT_LAYOUT_KEY) === "table" ? "table" : "cards",
  );

  const [noteDraft, setNoteDraft] = useState("");
  const [journalOpen, setJournalOpen] = useState(Boolean(initialHash.openJournal));
  const [noteEditorDate, setNoteEditorDate] = useState<string | null>(null);

  const [fitbitBusy, setFitbitBusy] = useState(false);
  const [silentSync, setSilentSync] = useState(false);
  const [toast, setToast] = useState("");
  const toastTimerRef = useRef<number | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  // Detail & cache maps
  const [activeWorkout, setActiveWorkout] = useState<WorkoutRecord | null>(null);
  const [routesMap, setRoutesMap] = useState<Record<string, RouteData>>({});
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState("");
  const [routeErrorCode, setRouteErrorCode] = useState<string | undefined>(undefined);

  const [swimsMap, setSwimsMap] = useState<Record<string, SwimData>>({});
  const [swimLoading, setSwimLoading] = useState(false);
  const [swimError, setSwimError] = useState("");

  const [intradayMap, setIntradayMap] = useState<Record<string, IntradayData>>({});
  const [intradayLoadingDates, setIntradayLoadingDates] = useState<Record<string, boolean>>({});
  const [intradayErrors, setIntradayErrors] = useState<Record<string, string>>({});

  const [shareRequest, setShareRequest] = useState<ShareRequest | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsCat, setSettingsCat] = useState<"display" | "sync" | "health">("display");

  const rangeDays = rangeChoice === "custom" ? customDays : rangeChoice;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(""), 3200);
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

  const loadData = useCallback(async (): Promise<HealthDashboard | null> => {
    try {
      const data = await paceApi.loadDashboard();
      setDashboard(data);
      setSelectedDate((prev) => prev || data.days.at(-1)?.date || data.today);
      setFitbitBusy(Boolean(data.sync?.running));
      return data;
    } catch (e) {
      showToast(`读取健康数据失败：${e instanceof Error ? e.message : String(e)}`);
      return null;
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

  const pollSyncStatus = useCallback(
    (isSilent: boolean) => {
      if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = window.setTimeout(async () => {
        try {
          const st = await paceApi.getFitbitSyncState();
          if (st.running) {
            setDashboard((prev) => (prev ? { ...prev, sync: st } : prev));
            pollSyncStatus(isSilent);
          } else {
            setFitbitBusy(false);
            setSilentSync(false);
            const refreshed = await loadData();
            if (st.error) {
              if (!isSilent || /授权已失效|重新连接/.test(st.error)) {
                showToast(`同步异常：${st.error}`);
              }
            } else if (refreshed) {
              cosSync.markLocalMutation();
              if (!isSilent) showToast("同步完成");
            }
          }
        } catch {
          setFitbitBusy(false);
          setSilentSync(false);
        }
      }, 1200);
    },
    [loadData, showToast, cosSync],
  );

  const startFitbitSync = useCallback(
    async (
      kind: "fetch" | "login" | "gps-login",
      options: { silent?: boolean; days?: number } = {},
    ) => {
      const days = options.days ?? Math.max(90, rangeDays);
      const isSilent = options.silent === true;
      try {
        setSilentSync(isSilent);
        setFitbitBusy(true);
        const st = await paceApi.startFitbitSync(kind, days);
        setDashboard((prev) => (prev ? { ...prev, sync: st } : prev));
        if (!isSilent) {
          showToast(
            kind === "gps-login"
              ? "请在浏览器中授权位置只读权限…"
              : kind === "login"
              ? "请在浏览器中完成 Google Health 授权…"
              : `正在同步最近 ${days} 天的 Fitbit 数据…`,
          );
        }
        pollSyncStatus(isSilent);
      } catch (e) {
        setFitbitBusy(false);
        setSilentSync(false);
        if (!isSilent) showToast(e instanceof Error ? e.message : String(e));
      }
    },
    [rangeDays, showToast, pollSyncStatus],
  );

  // Initial load + auto-sync check (every 30 min once per session)
  useEffect(() => {
    void loadData().then((data) => {
      if (!data) return;
      if (data.sync?.running) {
        pollSyncStatus(false);
        return;
      }
      if (!data.autoSyncEligible) return;
      if (window.sessionStorage.getItem("keeppace.autoSynced")) return;
      const age = data.lastSync ? Date.now() - Date.parse(data.lastSync) : Infinity;
      if (!Number.isFinite(age) || age > AUTO_SYNC_INTERVAL_MS) {
        window.sessionStorage.setItem("keeppace.autoSynced", "1");
        void startFitbitSync("fetch", { silent: true, days: 90 });
      }
    });
    return () => {
      if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const navigateView = useCallback((nextView: PaceView) => {
    setView(nextView);
    const restored = loadRangeState(nextView);
    setRangeChoice(restored.choice);
    setCustomDays(restored.custom);
    if (nextView === "sleep") setMetric("sleep");
    window.history.replaceState(null, "", `#${nextView}`);
  }, []);

  const handleSelectRange = useCallback(
    (choice: RangeChoice) => {
      setRangeChoice(choice);
      window.localStorage.setItem(`keeppace.range.${view}`, String(choice));
    },
    [view],
  );

  const handleApplyCustomDays = useCallback(
    (days: number) => {
      setCustomDays(days);
      setRangeChoice("custom");
      window.localStorage.setItem(`keeppace.customDays.${view}`, String(days));
      window.localStorage.setItem(`keeppace.range.${view}`, "custom");
      if (dashboard?.autoSyncEligible && !dashboard.sync?.running && days > 90) {
        const earliest = dashboard.days[0]?.date;
        const targetStart = shiftDate(dashboard.today, 1 - days);
        if (!earliest || earliest > targetStart) {
          void startFitbitSync("fetch", { silent: true, days });
        }
      }
    },
    [view, dashboard, startFitbitSync],
  );

  const latestDate = useMemo(
    () => dashboard?.days.at(-1)?.date ?? dashboard?.today ?? "",
    [dashboard],
  );

  const periodDays: HealthDay[] = useMemo(() => {
    if (!dashboard) return [];
    const end = latestDate || dashboard.today;
    const byDate = new Map(dashboard.days.map((d) => [d.date, d]));
    return Array.from({ length: rangeDays }, (_, i) => {
      const date = shiftDate(end, i - rangeDays + 1);
      return byDate.get(date) ?? { date };
    });
  }, [dashboard, latestDate, rangeDays]);

  const selectedDay: HealthDay = useMemo(() => {
    if (!dashboard) return { date: selectedDate };
    return dashboard.days.find((d) => d.date === selectedDate) ?? { date: selectedDate };
  }, [dashboard, selectedDate]);

  const selectedNote: HealthNote = useMemo(() => {
    if (!dashboard) return { date: selectedDate, text: "", tags: [] };
    return (
      dashboard.notes.find((n) => n.date === selectedDate) ?? {
        date: selectedDate,
        text: "",
        tags: [],
      }
    );
  }, [dashboard, selectedDate]);

  useEffect(() => {
    setNoteDraft(selectedNote.text || "");
  }, [selectedNote.date, selectedNote.text]);

  const selectedMainSleep: SleepRecord | undefined = useMemo(() => {
    if (!dashboard) return undefined;
    return dashboard.sleep
      .filter((s) => s.date === selectedDate && s.main)
      .sort((a, b) => (b.minutes ?? -1) - (a.minutes ?? -1))[0];
  }, [dashboard, selectedDate]);

  const saveNotePayload = useCallback(
    async (note: HealthNote, notify?: string) => {
      const saved = await paceApi.saveNote(note);
      setDashboard((prev) => {
        if (!prev) return prev;
        const others = prev.notes.filter((n) => n.date !== saved.date);
        return { ...prev, notes: [...others, saved] };
      });
      cosSync.markLocalMutation();
      if (notify) showToast(notify);
    },
    [cosSync, showToast],
  );

  const handleToggleTag = async (tag: string) => {
    if (!selectedDate) return;
    const nextTags = selectedNote.tags.includes(tag)
      ? selectedNote.tags.filter((t) => t !== tag)
      : [...selectedNote.tags, tag];
    try {
      await saveNotePayload({ date: selectedDate, text: noteDraft, tags: nextTags });
    } catch (e) {
      showToast(`保存标签失败：${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const handleQuickNoteSave = async () => {
    if (!selectedDate) return;
    try {
      await saveNotePayload(
        { date: selectedDate, text: noteDraft.trim(), tags: selectedNote.tags },
        "已记下并同步队列已更新",
      );
    } catch (e) {
      showToast(`保存手记失败：${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const fetchWorkoutRoute = useCallback(async (w: WorkoutRecord, refresh = false) => {
    setRouteError("");
    setRouteErrorCode(undefined);
    setRouteLoading(true);
    try {
      const route = await paceApi.loadWorkoutRoute(w.id, refresh);
      setRoutesMap((prev) => ({ ...prev, [w.id]: route }));
      if (route.points?.length) {
        setDashboard((prev) =>
          prev && !prev.cachedRouteIds.includes(w.id)
            ? { ...prev, cachedRouteIds: [...prev.cachedRouteIds, w.id] }
            : prev,
        );
      }
    } catch (e) {
      const err = e as ApiError;
      setRouteError(err.message || String(e));
      setRouteErrorCode(err.code);
    } finally {
      setRouteLoading(false);
    }
  }, []);

  const fetchWorkoutSwim = useCallback(async (w: WorkoutRecord, refresh = false) => {
    setSwimError("");
    setSwimLoading(true);
    try {
      const swim = await paceApi.loadSwim(w.id, refresh);
      setSwimsMap((prev) => ({ ...prev, [w.id]: swim }));
      if (swim.lengthCount > 0) {
        setDashboard((prev) =>
          prev && !prev.cachedSwimIds.includes(w.id)
            ? { ...prev, cachedSwimIds: [...prev.cachedSwimIds, w.id] }
            : prev,
        );
      }
    } catch (e) {
      setSwimError(e instanceof Error ? e.message : String(e));
    } finally {
      setSwimLoading(false);
    }
  }, []);

  const openWorkout = useCallback(
    (w: WorkoutRecord) => {
      setActiveWorkout(w);
      setRouteError("");
      setRouteErrorCode(undefined);
      setSwimError("");

      const hasRoute =
        w.hasGps === true ||
        Boolean(routesMap[w.id]) ||
        Boolean(dashboard?.cachedRouteIds.includes(w.id));
      if (hasRoute) {
        const cached = routesMap[w.id];
        if (!cached || (w.updatedAt && cached.workoutUpdatedAt !== w.updatedAt)) {
          void fetchWorkoutRoute(w, false);
        }
      }

      const isSwim =
        w.type === "SWIMMING" ||
        Boolean(swimsMap[w.id]) ||
        Boolean(dashboard?.cachedSwimIds.includes(w.id));
      if (isSwim) {
        const cachedSwim = swimsMap[w.id];
        if (!cachedSwim || (w.updatedAt && cachedSwim.workoutUpdatedAt !== w.updatedAt)) {
          void fetchWorkoutSwim(w, false);
        }
      }
    },
    [routesMap, swimsMap, dashboard?.cachedRouteIds, dashboard?.cachedSwimIds, fetchWorkoutRoute, fetchWorkoutSwim],
  );

  const handleLoadIntraday = useCallback(
    async (date: string, refresh: boolean) => {
      setIntradayLoadingDates((prev) => ({ ...prev, [date]: true }));
      setIntradayErrors((prev) => {
        const next = { ...prev };
        delete next[date];
        return next;
      });
      try {
        const res = await paceApi.loadIntraday(date, refresh);
        setIntradayMap((prev) => ({ ...prev, [date]: res }));
      } catch (e) {
        setIntradayErrors((prev) => ({
          ...prev,
          [date]: e instanceof Error ? e.message : String(e),
        }));
      } finally {
        setIntradayLoadingDates((prev) => ({ ...prev, [date]: false }));
      }
    },
    [],
  );

  const handleSavePreferences = async (prefs: HealthPreferences, nextTone: MapTone) => {
    const saved = await paceApi.savePreferences(prefs);
    setMapTone(nextTone);
    window.localStorage.setItem(MAP_TONE_KEY, nextTone);
    setDashboard((prev) => (prev ? { ...prev, preferences: saved } : prev));
    cosSync.markLocalMutation();
    showToast("健康目标与偏好已保存");
  };

  const handleExportJson = () => {
    if (!dashboard || !periodDays.length) return;
    const start = periodDays[0].date;
    const end = periodDays.at(-1)!.date;
    const knownDates = new Set(dashboard.days.map((d) => d.date));
    const inRange = (r: { date: string }) => r.date >= start && r.date <= end;
    const payload = {
      timezone: dashboard.timezone,
      exportedAt: new Date().toISOString(),
      range: { from: start, to: end },
      days: periodDays.filter((d) => knownDates.has(d.date)),
      weights: dashboard.weights.filter(inRange),
      workouts: dashboard.workouts.filter(inRange),
      notes: dashboard.notes.filter(inRange),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `KeepPace-${dashboard.today}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("已导出当前范围 JSON 数据");
  };

  const openTrendShare = useCallback(() => {
    const initialMetric =
      view === "trends" ? "weight" : view === "workouts" ? "walking" : view === "sleep" ? "sleep" : metric;
    const from = periodDays[0]?.date ?? dashboard?.days[0]?.date ?? selectedDate;
    const to = periodDays.at(-1)?.date ?? latestDate ?? selectedDate;
    setShareRequest({ kind: "trend", metric: initialMetric, from, to });
  }, [view, metric, periodDays, dashboard?.days, selectedDate, latestDate]);

  const mask = (v: string, placeholder = "••••") => (privacyMasked ? placeholder : v);

  // Page header copy per view
  const pageHeader = useMemo(() => {
    if (!dashboard || !selectedDate) {
      return { eyebrow: "", title: "正在打开知律健康空间…", subtitle: "" };
    }
    if (view === "today") {
      const brief = dailyBriefing(dashboard, selectedDate) as {
        headline: string;
        subline: string;
      };
      // The eyebrow already carries the date, so drop the "11月4日，" lead from past-day headlines.
      const title = brief.headline.replace(/^\d{1,2}月\d{1,2}日[，,]?\s*/, "") || "这一天没有记录。";
      const subtitle = brief.subline.replace(EMOJI_RE, "").trim();
      return { eyebrow: coverDate(selectedDate, dashboard.today), title, subtitle };
    }
    if (view === "workouts") {
      const start = periodDays[0]?.date ?? "";
      const end = periodDays.at(-1)?.date ?? "";
      const records = dashboard.workouts.filter((w) => w.date >= start && w.date <= end);
      const totalKm = sumPresent(records.map((w) => w.distanceKm));
      const gpsCount = records.filter(
        (w) => w.hasGps === true || dashboard.cachedRouteIds.includes(w.id),
      ).length;
      const parts = [`近 ${rangeDays} 天锻炼 ${records.length} 次`];
      if (valid(totalKm) && totalKm > 0) parts.push(`累计 ${valueText(totalKm, 1)} km`);
      if (gpsCount) parts.push(`含 ${gpsCount} 条路线`);
      return { eyebrow: `近 ${rangeDays} 天`, title: "运动与足迹", subtitle: parts.join(" · ") };
    }
    if (view === "sleep") {
      const parts: string[] = [];
      if (hasMetricReading("sleep", selectedDay.sleep)) parts.push(`主睡眠 ${durationText(selectedDay.sleep)}`);
      if (hasMetricReading("rhr", selectedDay.rhr)) parts.push(`静息心率 ${Math.round(selectedDay.rhr as number)}`);
      if (hasMetricReading("hrv", selectedDay.hrv)) parts.push(`HRV ${valueText(selectedDay.hrv, 1)} ms`);
      return {
        eyebrow: coverDate(selectedDate, dashboard.today),
        title: "睡眠与恢复",
        subtitle: parts.join(" · ") || "选择有记录的日期查看详情",
      };
    }
    const latest = dashboard.weights.at(-1);
    const first = dashboard.weights[0];
    const parts: string[] = [];
    if (latest) parts.push(`最新体重 ${valueText(latest.kg, 1)} kg`);
    if (first && latest && first.id !== latest.id) {
      const delta = latest.kg - first.kg;
      if (Math.abs(delta) >= 0.05) {
        parts.push(`累计${delta < 0 ? "轻了" : "重了"} ${valueText(Math.abs(delta), 1)} kg`);
      }
    }
    return {
      eyebrow: `近 ${rangeDays} 天`,
      title: "身体与趋势",
      subtitle: parts.join(" · ") || "观察长期体重与日常节律",
    };
  }, [dashboard, selectedDate, view, periodDays, rangeDays, selectedDay]);

  const syncNotice = useMemo(() => {
    if (!dashboard) return null;
    const sync = dashboard.sync;
    if (!sync.running && !sync.error && dashboard.connected === false && !isMobile) {
      return {
        tone: "info" as const,
        text: "在系统浏览器中确认 Google Health 授权后会自动同步。允许读取运动 GPS 后可查看路线。",
        action: null,
      };
    }
    if (sync.error && (!silentSync || /授权已失效|重新连接/.test(sync.error))) {
      return {
        tone: "error" as const,
        text: sync.error,
        action: () => void startFitbitSync("login"),
      };
    }
    if (sync.running && (sync.kind === "login" || sync.kind === "gps-login")) {
      return {
        tone: "info" as const,
        text: "请在浏览器中完成授权。运动 GPS 只读权限用于显示路线。",
        action: null,
      };
    }
    if (sync.running && !silentSync) {
      return {
        tone: "info" as const,
        text: `正在更新最近 ${sync.days ?? 90} 天的健康记录…`,
        action: null,
      };
    }
    return null;
  }, [dashboard, isMobile, silentSync, startFitbitSync]);

  const renderTodayView = () => {
    if (!dashboard) return null;
    const previous = dashboard.days.find((d) => d.date === shiftDate(selectedDate, -1));
    const baselines = computeBaselines(dashboard.days, selectedDate, dashboard.today) as Record<
      string,
      number | null
    >;
    const visibleMetrics = (
      dashboard.preferences.visibleMetrics?.length
        ? dashboard.preferences.visibleMetrics
        : ["steps", "sleep", "rhr", "hrv"]
    ) as MetricKey[];

    const dayWorkouts = dashboard.workouts.filter((w) => w.date === selectedDate);
    const recentWeight = dashboard.weights.filter((w) => w.date <= selectedDate).at(-1);
    const prevWeight = recentWeight
      ? dashboard.weights.filter((w) => w.date < recentWeight.date).at(-1)
      : null;
    const weightDelta = recentWeight && prevWeight ? recentWeight.kg - prevWeight.kg : null;

    const recovery = recoveryAssessment(selectedDay, baselines) as {
      status: string;
      label: string;
    };
    const totalNotes = dashboard.notes.filter((n) => n.text.trim() || n.tags.length > 0).length;

    const sparkWindow = periodDays.slice(-7);

    return (
      <>
        {/* Full Annual Heatmap + Sliding 7-day Strip */}
        <AnnualHeatmap
          dashboard={dashboard}
          metric={heatmapMetric}
          scope={heatmapScope}
          selectedDate={selectedDate}
          theme={resolvedTheme}
          isMobile={isMobile}
          privacyMasked={privacyMasked}
          showQuickStrip
          onChangeMetric={setHeatmapMetric}
          onChangeScope={setHeatmapScope}
          onSelectDate={setSelectedDate}
          onShare={(m, s) => setShareRequest({ kind: "heatmap", metric: m, scope: s })}
        />

        {/* Visible Health Metric Cards (Clickable to sync with TrendPanel) */}
        <section
          className={isMobile ? "pace-mobile-vitals" : "pace-metrics-grid"}
          style={
            !isMobile
              ? { gridTemplateColumns: `repeat(${Math.min(4, Math.max(1, visibleMetrics.length))}, minmax(0, 1fr))` }
              : undefined
          }
          aria-label="每日健康指标"
        >
          {visibleMetrics.map((key) => {
            const info = METRIC_INFO[key];
            if (!info) return null;
            const IconComp = METRIC_ICONS[key];
            const val = hasMetricReading(key, selectedDay[key]) ? (selectedDay[key] as number) : null;
            const prevVal = hasMetricReading(key, previous?.[key]) ? (previous?.[key] as number) : null;
            const delta = val !== null && prevVal !== null ? val - prevVal : null;

            let caption = "";
            if (key === "steps" && selectedDate === dashboard.today && valid(val)) {
              const rem = dashboard.preferences.stepsGoal - val;
              caption = rem <= 0 ? "今日目标已达成" : `还差 ${valueText(rem)} 步`;
            } else if (delta !== null) {
              const rounded =
                key === "sleep"
                  ? Math.round(delta)
                  : key === "hrv"
                  ? Math.round(delta * 10) / 10
                  : Math.round(delta);
              caption =
                rounded === 0
                  ? "与前一日持平"
                  : `较前一日 ${rounded > 0 ? "+" : ""}${
                      key === "sleep"
                        ? `${rounded} 分钟`
                        : `${valueText(rounded, key === "hrv" ? 1 : 0)} ${info.unit}`
                    }`;
            } else if (valid(val) && valid(baselines[key])) {
              const diff = val - (baselines[key] as number);
              const thr = key === "steps" ? 200 : key === "sleep" ? 10 : 1;
              caption =
                Math.abs(diff) < thr
                  ? "与平时持平"
                  : `比平时${diff > 0 ? "高" : "低"} ${
                      key === "sleep"
                        ? `${Math.round(Math.abs(diff))} 分钟`
                        : valueText(Math.abs(diff), key === "hrv" ? 1 : 0)
                    }`;
            }

            const sparkVals = sparkWindow.map((d) => d[key] as number | null | undefined);
            const stepsPct =
              key === "steps" && valid(val)
                ? Math.min(100, Math.round((val / Math.max(1, dashboard.preferences.stepsGoal)) * 100))
                : 0;
            const isActiveMetric = metric === key;

            return (
              <button
                key={key}
                type="button"
                className={`pace-card pace-card-interactive pace-metric-btn ${
                  isActiveMetric ? "is-metric-active" : ""
                }`}
                style={{ "--pace-metric": METRIC_COLORS[key] } as CSSProperties}
                aria-pressed={isActiveMetric}
                onClick={() => setMetric(key)}
              >
                <div className="pace-metric-head">
                  <span className="pace-metric-icon">
                    <IconComp size={isMobile ? 12 : 14} />
                  </span>
                  {info.name}
                </div>

                <div className="pace-metric-val ks-tnum">
                  {privacyMasked ? (
                    "••"
                  ) : key === "sleep" ? (
                    valid(val) ? (
                      <>
                        {Math.floor(Math.round(val) / 60)}
                        <small>小时</small>
                        {Math.round(val) % 60}
                        <small>分</small>
                      </>
                    ) : (
                      "—"
                    )
                  ) : (
                    <>
                      {valueText(val, key === "hrv" ? 1 : 0)}
                      {valid(val) && <small>{info.unit}</small>}
                    </>
                  )}
                </div>

                <div className="pace-metric-caption">{privacyMasked ? "已隐藏" : caption || "\u00a0"}</div>

                {!isMobile && <Sparkline values={sparkVals} metric={key} color={METRIC_COLORS[key]} />}

                {key === "steps" && !isMobile && (
                  <>
                    <div className="pace-progress-track">
                      <div className="pace-progress-fill" style={{ width: `${stepsPct}%` }} />
                    </div>
                    <div className="pace-metric-goal">
                      目标 {dashboard.preferences.stepsGoal.toLocaleString()} · 已达成 {stepsPct}%
                    </div>
                  </>
                )}
              </button>
            );
          })}
        </section>

        {/* Quick Check-in + Day Highlights (Sleep summary, Workouts, Weight) */}
        <div className={isMobile ? "pace-workout-list" : "pace-two-col"}>
          <section className="pace-card pace-journal-card">
            <div className="pace-card-head" style={{ marginBottom: 0 }}>
              <h2 className="pace-card-title">
                {selectedDate === dashboard.today ? "今天怎么样" : `${dateLabel(selectedDate)} 随手记`}
              </h2>
              <div className="pace-card-actions">
                {totalNotes > 0 && (
                  <button type="button" className="ks-btn pace-btn-sm" onClick={() => setJournalOpen(true)}>
                    全部记录 {totalNotes}
                  </button>
                )}
                <button
                  type="button"
                  className="ks-btn pace-btn-sm"
                  onClick={() => setNoteEditorDate(selectedDate)}
                >
                  <NotebookPen size={13} /> 详细写
                </button>
              </div>
            </div>

            <div className="pace-tag-row">
              {Object.entries(TAG_META as Record<string, { icon: string; label: string }>).map(
                ([key, meta]) => {
                  const active = selectedNote.tags.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`pace-tag-btn ${active ? "is-active" : ""}`}
                      aria-pressed={active}
                      onClick={() => void handleToggleTag(key)}
                    >
                      {active && <Check size={12} strokeWidth={2.2} />}
                      {meta.label}
                    </button>
                  );
                },
              )}
            </div>
            <form
              className="pace-note-form"
              onSubmit={(e) => {
                e.preventDefault();
                void handleQuickNoteSave();
              }}
            >
              <label className="pace-note-field">
                <span className="pace-note-quote" aria-hidden="true">
                  “
                </span>
                <textarea
                  className="pace-note-input"
                  aria-label="随手记"
                  rows={2}
                  maxLength={1000}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                  placeholder="随手记一句感受，回车保存…"
                />
              </label>
              <div className="pace-note-foot">
                <span className="pace-note-caption">
                  {selectedNote.updatedAt && selectedNote.text.trim()
                    ? `${fmtClock(selectedNote.updatedAt)} 记下`
                    : "回车保存 · Shift + 回车换行"}
                </span>
                <button type="submit" className="ks-btn ks-btn-primary pace-note-save">
                  保存
                </button>
              </div>
            </form>
          </section>

          <div className="pace-day-side">
            {/* Sleep Summary Quick Card */}
            {selectedMainSleep && (
              <button
                type="button"
                className="pace-card pace-card-interactive pace-sleep-card"
                onClick={() => navigateView("sleep")}
              >
                <span className="pace-sleep-card-head">
                  <span className="pace-sleep-card-label">
                    <span className="pace-metric-icon" style={{ "--pace-metric": METRIC_COLORS.sleep } as CSSProperties}>
                      <Moon size={14} />
                    </span>
                    {selectedDate === dashboard.today ? "昨晚睡眠" : "当晚睡眠"} ·{" "}
                    {fmtClock(selectedMainSleep.start)}–{fmtClock(selectedMainSleep.end)}
                  </span>
                  <span className="pace-sleep-card-total">
                    {recovery.status !== "none" && (
                      <span className={`pace-status-pill is-${recovery.status}`}>
                        {recovery.label}
                      </span>
                    )}
                    <strong className="ks-tnum">{mask(durationText(selectedMainSleep.minutes))}</strong>
                  </span>
                </span>
                {(() => {
                  const s = selectedMainSleep.summary ?? {};
                  const stages = (["DEEP", "LIGHT", "REM", "AWAKE"] as const).filter((k) => (s[k] ?? 0) > 0);
                  const total = Math.max(
                    1,
                    stages.reduce((acc, k) => acc + (s[k] ?? 0), 0),
                  );
                  const hm = (mins: number) =>
                    `${Math.floor(mins / 60)}:${String(Math.round(mins % 60)).padStart(2, "0")}`;
                  if (!stages.length) return null;
                  return (
                    <>
                      <span className="pace-sleep-bar">
                        {stages.map((k) => (
                          <span
                            key={k}
                            style={{
                              width: `${((s[k] ?? 0) / total) * 100}%`,
                              background: SLEEP_STAGE_META[k].color,
                            }}
                          />
                        ))}
                      </span>
                      {!isMobile && (
                        <span className="pace-sleep-legend">
                          {stages.map((k) => (
                            <span key={k}>
                              <i style={{ background: SLEEP_STAGE_META[k].color }} />
                              {SLEEP_STAGE_META[k].name}
                              <b className="ks-tnum">{mask(hm(s[k] ?? 0), "•:••")}</b>
                            </span>
                          ))}
                        </span>
                      )}
                    </>
                  );
                })()}
              </button>
            )}

            {/* Day Workouts + Recent Weight Card */}
            <section className="pace-card pace-day-workouts">
              <div>
                <div className="pace-card-head" style={{ marginBottom: 14 }}>
                  <h2 className="pace-card-title pace-title-sm">
                    {selectedDate === dashboard.today ? "今日锻炼" : "当天锻炼"}
                  </h2>
                  <button type="button" className="pace-link-btn" onClick={() => navigateView("workouts")}>
                    全部 <ArrowRight size={13} />
                  </button>
                </div>

                {dayWorkouts.length > 0 ? (
                  <div className="pace-workout-list">
                    {dayWorkouts.slice(0, 2).map((w) => {
                      const disp = workoutDisplay(w) as { title: string };
                      const hasR = w.hasGps === true || dashboard.cachedRouteIds.includes(w.id);
                      const bits = [secondsText(w.activeSeconds ?? w.elapsedSeconds)];
                      if (valid(w.distanceKm) && w.distanceKm > 0) {
                        bits.unshift(`${valueText(w.distanceKm, 2)} km`);
                      }
                      return (
                        <button
                          key={w.id}
                          type="button"
                          className="pace-workout-row"
                          onClick={() => openWorkout(w)}
                        >
                          <span className="pace-workout-row-title">
                            <strong>{disp.title}</strong>
                            {hasR && (
                              <span className="pace-gps-badge">
                                <MapPin size={11} /> 路线
                              </span>
                            )}
                          </span>
                          <span className="pace-workout-row-meta ks-tnum">{mask(bits.join(" · "))}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="pace-quiet-line">
                    {selectedDate === dashboard.today ? "今天还没记录锻炼" : "当天没有锻炼记录"}
                  </div>
                )}
              </div>

              <button type="button" className="pace-weight-row" onClick={() => navigateView("trends")}>
                <span className="pace-weight-row-main">
                  <Scale size={14} style={{ color: "var(--ks-accent-text)" }} />
                  <span>最近体重</span>
                  <strong className="ks-tnum">
                    {privacyMasked ? "••.•" : recentWeight ? valueText(recentWeight.kg, 1) : "—"}
                    {recentWeight && <small>kg</small>}
                  </strong>
                </span>
                <span className="pace-weight-row-meta">
                  {recentWeight ? dateLabel(recentWeight.date) : "尚未称重"}
                  {weightDelta !== null && Math.abs(weightDelta) >= 0.05 && (
                    <span className={`pace-delta-pill ${weightDelta < 0 ? "is-down" : "is-up"}`}>
                      {mask(`${weightDelta > 0 ? "+" : "−"}${valueText(Math.abs(weightDelta), 1)} kg`, "••")}
                    </span>
                  )}
                </span>
              </button>
            </section>
          </div>
        </div>

        {/* Trend Chart + Recent Assistant Insights */}
        <div className="pace-two-col">
          <TrendPanel
            days={periodDays}
            today={dashboard.today}
            rangeDays={rangeDays}
            metric={metric}
            title="近期趋势"
            stepsGoal={dashboard.preferences.stepsGoal}
            selectedDate={selectedDate}
            isMobile={isMobile}
            privacyMasked={privacyMasked}
            onChangeMetric={setMetric}
            onSelectDate={setSelectedDate}
          />
          <InsightsPanel
            dashboard={dashboard}
            periodDays={periodDays}
            selectedDate={selectedDate}
            onOpenShare={openTrendShare}
          />
        </div>

        {/* 24-Hour Intraday Rhythm & Sedentary */}
        <IntradayPanel
          date={selectedDate}
          today={dashboard.today}
          day={selectedDay}
          mainSleep={selectedMainSleep}
          data={intradayMap[selectedDate]}
          loading={Boolean(intradayLoadingDates[selectedDate])}
          error={intradayErrors[selectedDate]}
          privacyMasked={privacyMasked}
          onLoad={(refresh) => void handleLoadIntraday(selectedDate, refresh)}
        />
      </>
    );
  };

  const renderViewContent = () => {
    if (!dashboard) {
      return (
        <div
          className="pace-card"
          style={{ textAlign: "center", padding: "48px 16px", color: "var(--ks-muted)" }}
        >
          正在读取本地健康手记…
        </div>
      );
    }

    return (
      <>
        {/* Unified Page Heading */}
        <CoverPlate
          aria-label="页面概览"
          compact={isMobile}
          eyebrow={pageHeader.eyebrow}
          title={pageHeader.title}
          sub={pageHeader.subtitle}
          actions={
            !isMobile ? (
              <>
                <button type="button" className="ks-btn" onClick={openTrendShare}>
                  <Share2 size={14} /> 分享手记
                </button>
                <button
                  type="button"
                  className="ks-btn ks-btn-primary"
                  disabled={fitbitBusy}
                  onClick={() => void startFitbitSync(dashboard.connected ? "fetch" : "login")}
                >
                  <RefreshCw size={14} className={fitbitBusy ? "ks-spin" : ""} />
                  {dashboard.connected ? (fitbitBusy ? "同步中…" : "同步 Fitbit") : "连接 Fitbit"}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="ks-btn"
                style={{ height: 30, fontSize: 11.5, padding: "0 10px" }}
                onClick={openTrendShare}
              >
                <Share2 size={13} /> 分享
              </button>
            )
          }
        />

        {/* Sync Status / Error Notice */}
        {syncNotice && (
          <div className={`pace-notice is-${syncNotice.tone}`}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {syncNotice.tone === "error" ? <AlertCircle size={15} /> : <Info size={15} />}
              <span>{syncNotice.text}</span>
            </div>
            {syncNotice.action && (
              <button
                type="button"
                className="ks-btn"
                style={{ height: 28, fontSize: 11.5 }}
                onClick={syncNotice.action}
              >
                重新连接
              </button>
            )}
          </div>
        )}

        {/* Shared Range Toolbar for Workouts, Sleep, Body/Trends */}
        {view !== "today" && (
          <RangeToolbar
            rangeChoice={rangeChoice}
            customDays={customDays}
            showDateStrip={view === "sleep"}
            days={periodDays}
            selectedDate={selectedDate}
            latestDate={latestDate}
            today={dashboard.today}
            isMobile={isMobile}
            onSelectRange={handleSelectRange}
            onApplyCustomDays={handleApplyCustomDays}
            onSelectDate={setSelectedDate}
          />
        )}

        {view === "today" && renderTodayView()}

        {view === "workouts" && (
          <WorkoutsView
            dashboard={dashboard}
            periodDays={periodDays}
            selectedDate={selectedDate}
            selectedDay={selectedDay}
            workoutFilter={workoutFilter}
            onlyGps={onlyGps}
            onlyDay={onlyDay}
            layout={workoutLayout}
            privacyMasked={privacyMasked}
            onChangeFilter={setWorkoutFilter}
            onToggleOnlyGps={() => setOnlyGps((v) => !v)}
            onToggleOnlyDay={() => setOnlyDay((v) => !v)}
            onChangeLayout={(l) => {
              setWorkoutLayout(l);
              window.localStorage.setItem(WORKOUT_LAYOUT_KEY, l);
            }}
            onOpenWorkout={openWorkout}
          />
        )}

        {view === "sleep" && (
          <SleepView
            dashboard={dashboard}
            periodDays={periodDays}
            rangeDays={rangeDays}
            selectedDate={selectedDate}
            selectedDay={selectedDay}
            metric={metric}
            isMobile={isMobile}
            privacyMasked={privacyMasked}
            onChangeMetric={setMetric}
            onSelectDate={setSelectedDate}
            onOpenNoteEditor={setNoteEditorDate}
          />
        )}

        {view === "trends" && (
          <BodyTrendsView
            dashboard={dashboard}
            periodDays={periodDays}
            rangeDays={rangeDays}
            selectedDate={selectedDate}
            metric={metric}
            isMobile={isMobile}
            privacyMasked={privacyMasked}
            onChangeMetric={setMetric}
            onSelectDate={setSelectedDate}
            onOpenHealthSettings={() => {
              setSettingsCat("health");
              setSettingsOpen(true);
            }}
            onOpenShare={openTrendShare}
          />
        )}
      </>
    );
  };

  const activeHasRoute = Boolean(
    activeWorkout &&
      (activeWorkout.hasGps === true ||
        routesMap[activeWorkout.id] ||
        dashboard?.cachedRouteIds.includes(activeWorkout.id)),
  );
  const activeIsSwim = Boolean(
    activeWorkout &&
      (activeWorkout.type === "SWIMMING" ||
        swimsMap[activeWorkout.id] ||
        dashboard?.cachedSwimIds.includes(activeWorkout.id)),
  );

  const sharedModals = (
    <>
      <WorkoutRouteSheet
        workout={activeWorkout}
        route={activeWorkout ? routesMap[activeWorkout.id] ?? null : null}
        routeLoading={routeLoading}
        routeError={routeError}
        routeErrorCode={routeErrorCode}
        swim={activeWorkout ? swimsMap[activeWorkout.id] ?? null : null}
        swimLoading={swimLoading}
        swimError={swimError}
        hasRoute={activeHasRoute}
        isSwim={activeIsSwim}
        mapTone={mapTone}
        timezone={dashboard?.timezone ?? "Asia/Singapore"}
        isMobile={isMobile}
        privacyMasked={privacyMasked}
        onRefreshRoute={() => activeWorkout && void fetchWorkoutRoute(activeWorkout, true)}
        onRefreshSwim={() => activeWorkout && void fetchWorkoutSwim(activeWorkout, true)}
        onAuthorizeGps={() => void startFitbitSync("gps-login")}
        onShareRoute={(w, r) => setShareRequest({ kind: "route", workout: w, route: r })}
        onClose={() => setActiveWorkout(null)}
      />

      <SharePosterSheet
        request={shareRequest}
        dashboard={dashboard}
        defaultRange={{
          from: periodDays[0]?.date ?? dashboard?.days[0]?.date ?? selectedDate,
          to: periodDays.at(-1)?.date ?? latestDate ?? selectedDate,
        }}
        theme={resolvedTheme}
        isMobile={isMobile}
        onClose={() => setShareRequest(null)}
        onToast={showToast}
      />

      <JournalListModal
        open={journalOpen}
        notes={dashboard?.notes ?? []}
        selectedDate={selectedDate || dashboard?.today || ""}
        isMobile={isMobile}
        onEditNote={(d) => setNoteEditorDate(d)}
        onClose={() => setJournalOpen(false)}
      />

      <NoteEditorModal
        date={noteEditorDate}
        notes={dashboard?.notes ?? []}
        isMobile={isMobile}
        onSave={(note) => saveNotePayload(note, "生活记录已保存")}
        onClose={() => setNoteEditorDate(null)}
      />

      {dashboard && (
        <SettingsModal
          open={settingsOpen}
          initialCategory={settingsCat}
          isMobile={isMobile}
          appearance={appearance}
          preferences={dashboard.preferences}
          mapTone={mapTone}
          connectedFitbit={dashboard.connected}
          sync={cosSync}
          onChangeAppearance={setAppearance}
          onSavePreferences={handleSavePreferences}
          onExportJson={handleExportJson}
          onConnectFitbit={() => {
            setSettingsOpen(false);
            void startFitbitSync("login");
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {toast && <div className="pace-toast">{toast}</div>}
    </>
  );

  const navItems: Array<{ key: PaceView; label: string; mobileLabel: string; icon: typeof Sun }> = [
    { key: "today", label: "今天", mobileLabel: "今天", icon: Sun },
    { key: "workouts", label: "运动与足迹", mobileLabel: "运动", icon: Footprints },
    { key: "sleep", label: "睡眠与恢复", mobileLabel: "睡眠", icon: Moon },
    { key: "trends", label: "身体与趋势", mobileLabel: "趋势", icon: Activity },
  ];

  // =========================================================================
  // ANDROID MOBILE SHELL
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

        <nav className="pace-mobile-nav" aria-label="移动端主导航">
          {navItems.map((item) => {
            const IconComp = item.icon;
            const active = view === item.key;
            return (
              <button
                key={item.key}
                type="button"
                className={`pace-mobile-tab ${active ? "is-active" : ""}`}
                onClick={() => navigateView(item.key)}
              >
                <span className="pace-mobile-tab-icon">
                  <IconComp size={18} strokeWidth={active ? 2 : 1.7} />
                </span>
                <span>{item.mobileLabel}</span>
              </button>
            );
          })}
        </nav>

        {sharedModals}
      </div>
    );
  }

  // =========================================================================
  // DESKTOP SHELL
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

        {!collapsed && <div className="pace-nav-label">手记</div>}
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
                onClick={() => navigateView(item.key)}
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
              disabled={fitbitBusy}
              onClick={() => void startFitbitSync(dashboard?.connected ? "fetch" : "login")}
            >
              <span className="pace-device-icon">
                <Watch size={17} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div className="pace-device-name">Fitbit Air</div>
                <div className="pace-device-status">
                  <span className={`pace-device-dot ${dashboard?.connected ? "" : "is-offline"}`} />
                  {fitbitBusy
                    ? "同步中…"
                    : dashboard?.lastSync
                    ? relativeSyncText(dashboard.lastSync)
                    : "点击连接同步"}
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

      {sharedModals}
    </div>
  );
}
