import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { CosSyncApi, OverlayWindowActions, UpdateApi, UpdateInfo, UpdateProgress } from "@keep-suite/ui";
import {
  addSleepTotals,
  DEFAULT_PREFERENCES,
  localDate,
  normalize,
  normalizeIntraday,
  normalizeSwimLengths,
  TIMEZONE,
  validateNote,
  validatePreferences,
} from "../public/health-model.js";
import { collectHistory, planHistory, snapshotCoverage } from "../public/history.js";
import { routeFromRows } from "../public/track.js";
import type {
  FitbitSyncState,
  HealthDashboard,
  HealthNote,
  HealthPreferences,
  IntradayData,
  RouteData,
  SwimData,
  WorkoutRecord,
} from "./types";

export interface ApiError extends Error {
  status?: number;
  code?: string;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function isMobileViewport(): boolean {
  if (typeof window === "undefined") return false;
  return (
    import.meta.env.VITE_FORCE_MOBILE === "1" ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    window.matchMedia?.("(max-width: 760px)").matches === true
  );
}

async function storage<T = unknown>(action: string, data: unknown = {}): Promise<T> {
  return invoke<T>("storage", { action, data });
}

async function googleRead(
  resource: string,
  query: Array<[string, string]> = [],
  body: unknown = null,
): Promise<string> {
  try {
    return await invoke<string>("google_read", { resource, query, body });
  } catch (e: unknown) {
    const errObj = e as { message?: string; status?: number };
    const err = new Error(errObj?.message ?? String(e)) as ApiError;
    err.status = errObj?.status;
    throw err;
  }
}

interface DataRequestParams {
  type: string;
  operation: string;
  from?: string;
  to?: string;
  token?: string;
  id?: string;
}

function dataRequest({ type, operation, from = "", to = "", token, id }: DataRequestParams) {
  if (operation === "identity") return googleRead("identity");
  const resource = `dataTypes/${type}/dataPoints`;
  if (operation === "get") return googleRead(`${resource}/${id}`);
  const end = new Date(Date.parse(to) + 86400000).toISOString().slice(0, 10);
  if (operation === "daily-rollup") {
    const civil = (date: string) => {
      const [year, month, day] = date.split("-").map(Number);
      return { date: { year, month, day } };
    };
    return googleRead(`${resource}:dailyRollUp`, [], {
      range: { start: civil(from), end: civil(end) },
      windowSizeDays: 1,
      ...(token ? { pageToken: token } : {}),
    });
  }
  if (operation === "rollup") {
    const startTime = new Date(`${from}T00:00:00+08:00`).toISOString();
    const endTime = new Date(`${end}T00:00:00+08:00`).toISOString();
    return googleRead(`${resource}:rollUp`, [], {
      range: { startTime, endTime },
      windowSize: "3600s",
      ...(token ? { pageToken: token } : {}),
    });
  }
  const fieldMap: Record<string, string> = {
    sleep: "sleep.interval.civil_end_time",
    exercise: "exercise.interval.civil_start_time",
    sedentary_period: "sedentary_period.interval.civil_start_time",
    swim_lengths_data: "swim_lengths_data.interval.civil_start_time",
    weight: "weight.sample_time.physical_time",
    height: "height.sample_time.physical_time",
  };
  const field = fieldMap[type.replaceAll("-", "_")] ?? `${type.replaceAll("-", "_")}.date`;
  const bound = (date: string) =>
    ["weight", "height"].includes(type)
      ? new Date(`${date}T00:00:00+08:00`).toISOString()
      : ["sleep", "exercise", "sedentary-period", "swim-lengths-data"].includes(type)
      ? `${date}T00:00:00`
      : date;
  const query: Array<[string, string]> = [
    ["filter", `${field} >= "${bound(from)}" AND ${field} < "${bound(end)}"`],
  ];
  if (operation === "reconcile") {
    if (token) query.push(["pageToken", token]);
    return googleRead(`${resource}:reconcile`, query);
  }
  query.push(["pageSize", type === "exercise" || type === "sleep" ? "25" : "500"]);
  if (token) query.push(["pageToken", token]);
  return googleRead(resource, query);
}

async function collectAllPages(type: string, operation: string, from: string, to: string) {
  const field = operation === "rollup" ? "rollupDataPoints" : "dataPoints";
  const points: unknown[] = [];
  let token = "";
  for (let i = 0; i < 20; i++) {
    const doc = JSON.parse(await dataRequest({ type, operation, from, to, token })) as Record<
      string,
      unknown
    >;
    const batch = doc[field];
    if (Array.isArray(batch)) points.push(...batch);
    token = typeof doc.nextPageToken === "string" ? doc.nextPageToken : "";
    if (!token) break;
  }
  return { [field]: points };
}

async function importSnapshot(id: string, skipInvalid = false): Promise<void> {
  let snapshot: Record<string, unknown>;
  try {
    const res = await storage<{ manifest: unknown; docs: Record<string, unknown>; account?: string }>(
      "snapshot",
      { id },
    );
    snapshot = normalize(res.manifest, (type: string) => res.docs[type]);
    if (res.account) {
      Object.assign(snapshot, { account: res.account, covered: snapshotCoverage(res.manifest) });
    }
  } catch (error) {
    if (skipInvalid) return;
    throw error;
  }
  await storage("import", { id, ...snapshot });
}

let fitbitSyncState: FitbitSyncState = {
  running: false,
  kind: null,
  days: undefined,
  error: null,
  finishedAt: null,
};

async function runFitbitSync(kind: "fetch" | "login" | "gps-login", days?: number): Promise<void> {
  try {
    if (kind !== "fetch") {
      await invoke("connect", { gps: kind === "gps-login" });
    }
    const plan = planHistory({ lookback: days });
    fitbitSyncState.kind = "fetch";
    const id = await storage<string>("begin");
    const save = (file: string, value: unknown) => storage("write", { id, file, value });
    const manifest = await collectHistory(
      plan,
      async (query: unknown, file: string) => {
        const value = JSON.parse(await dataRequest(query as DataRequestParams));
        await save(file, value);
        return value;
      },
      save,
      {
        onProgress: () => {},
        readCoverage: (account: string, from: string, to: string) =>
          storage("coverage", { account, from, to }),
      } as Parameters<typeof collectHistory>[3],
    );
    if (manifest) await importSnapshot(id);
  } catch (error: unknown) {
    fitbitSyncState.error = error instanceof Error ? error.message : String(error);
  } finally {
    fitbitSyncState.running = false;
    fitbitSyncState.finishedAt = new Date().toISOString();
  }
}

function parseTcx(text: string): RouteData {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (
    doc.documentElement.localName !== "TrainingCenterDatabase" ||
    doc.getElementsByTagName("parsererror").length
  ) {
    throw new Error("Google 返回的轨迹格式无效。");
  }
  const rows: Array<Record<string, unknown>> = [];
  const tracks = Array.from(doc.getElementsByTagNameNS("*", "Track"));
  tracks.forEach((track, group) => {
    const pts = Array.from(track.getElementsByTagNameNS("*", "Trackpoint"));
    for (const point of pts) {
      const f = (name: string) => point.getElementsByTagNameNS("*", name)[0]?.textContent?.trim();
      rows.push({
        group,
        time: f("Time"),
        latitude_deg: f("LatitudeDegrees"),
        longitude_deg: f("LongitudeDegrees"),
        altitude_m: f("AltitudeMeters"),
        distance_m: f("DistanceMeters"),
        heart_rate_bpm: f("HeartRateBpm"),
        speed_mps: f("Speed"),
      });
    }
  });
  return routeFromRows(rows) as unknown as RouteData;
}

const routeJobs = new Map<string, Promise<RouteData>>();
const intradayJobs = new Map<string, Promise<IntradayData>>();
const swimJobs = new Map<string, Promise<SwimData>>();

async function webFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-Local-Request": "1",
      ...(options.headers ?? {}),
    },
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    const err = new Error(
      typeof data.error === "string" ? data.error : "请求未完成，请重试。",
    ) as ApiError;
    err.status = res.status;
    err.code = typeof data.code === "string" ? data.code : undefined;
    throw err;
  }
  return data as unknown as T;
}

export const paceApi = {
  async loadDashboard(): Promise<HealthDashboard> {
    if (!isTauriRuntime()) {
      const data = await webFetch<HealthDashboard>("/api/dashboard");
      return {
        ...data,
        weights: data.weights ?? [],
        workouts: data.workouts ?? [],
        cachedRouteIds: data.cachedRouteIds ?? [],
        cachedSwimIds: data.cachedSwimIds ?? [],
        notes: data.notes ?? [],
        preferences: { ...DEFAULT_PREFERENCES, ...(data.preferences ?? {}) },
      };
    }
    const pending = await storage<string[]>("pending");
    for (const id of pending) {
      await importSnapshot(id, true);
    }
    const raw = await storage<
      Omit<HealthDashboard, "timezone" | "today" | "autoSyncEligible" | "sync">
    >("dashboard");
    addSleepTotals(raw.days, raw.sleep);
    return {
      ...raw,
      weights: raw.weights ?? [],
      workouts: raw.workouts ?? [],
      cachedRouteIds: raw.cachedRouteIds ?? [],
      cachedSwimIds: raw.cachedSwimIds ?? [],
      notes: raw.notes ?? [],
      preferences: { ...DEFAULT_PREFERENCES, ...(raw.preferences ?? {}) },
      timezone: TIMEZONE,
      today: localDate(),
      autoSyncEligible: raw.connected === true,
      sync: { ...fitbitSyncState },
    };
  },

  async saveNote(note: HealthNote): Promise<HealthNote> {
    if (!isTauriRuntime()) {
      return webFetch<HealthNote>("/api/note", {
        method: "PUT",
        body: JSON.stringify(note),
      });
    }
    return storage<HealthNote>("note", validateNote(note));
  },

  async savePreferences(prefs: HealthPreferences): Promise<HealthPreferences> {
    if (!isTauriRuntime()) {
      return webFetch<HealthPreferences>("/api/preferences", {
        method: "PUT",
        body: JSON.stringify(prefs),
      });
    }
    return storage<HealthPreferences>("preferences", validatePreferences(prefs));
  },

  async getFitbitSyncState(): Promise<FitbitSyncState> {
    if (!isTauriRuntime()) {
      return webFetch<FitbitSyncState>("/api/sync");
    }
    return { ...fitbitSyncState };
  },

  async startFitbitSync(
    kind: "fetch" | "login" | "gps-login",
    days = 90,
  ): Promise<FitbitSyncState> {
    if (!isTauriRuntime()) {
      const endpoint =
        kind === "gps-login" ? "/api/connect-gps" : kind === "login" ? "/api/connect" : "/api/sync";
      return webFetch<FitbitSyncState>(endpoint, {
        method: "POST",
        body: JSON.stringify({ days }),
      });
    }
    if (fitbitSyncState.running) throw new Error("已有同步或连接正在进行。");
    fitbitSyncState = { running: true, kind, days, error: null, finishedAt: null };
    void runFitbitSync(kind, days);
    return { ...fitbitSyncState };
  },

  async loadWorkoutRoute(id: string, refresh = false): Promise<RouteData> {
    if (!isTauriRuntime()) {
      return webFetch<RouteData>(`/api/workouts/${id}/route`, {
        method: "POST",
        body: JSON.stringify({ refresh }),
      });
    }
    if (routeJobs.has(id)) return routeJobs.get(id)!;
    if (routeJobs.size >= 2) throw new Error("正在读取其他轨迹，请稍后重试。");
    const job = (async () => {
      const { googleId, updatedAt, cached } = await storage<{
        googleId?: string;
        updatedAt?: string;
        cached?: RouteData;
      }>("route", { id });
      if (!refresh && cached && (!updatedAt || updatedAt === cached.workoutUpdatedAt)) {
        return { ...cached, cached: true };
      }
      if (!googleId) {
        if (cached) return { ...cached, cached: true };
        throw new Error("这条运动暂时没有离线 GPS 轨迹缓存（可在桌面端连接 Fitbit 后拉取）。");
      }
      try {
        const text = await googleRead(
          `dataTypes/exercise/dataPoints/${googleId}:exportExerciseTcx`,
          [["alt", "media"]],
        );
        const route: RouteData = {
          ...parseTcx(text),
          workoutUpdatedAt: updatedAt ?? null,
          fetchedAt: new Date().toISOString(),
        };
        await storage("saveRoute", { id, route });
        return { ...route, cached: false };
      } catch (e: unknown) {
        const err = e as ApiError;
        if (
          err.status === 401 ||
          err.status === 403 ||
          /授权已失效|先连接 Google/.test(err.message ?? "")
        ) {
          const scopeErr = new Error("读取运动 GPS 需要额外的位置只读授权。") as ApiError;
          scopeErr.code = "GPS_SCOPE_REQUIRED";
          scopeErr.status = err.status;
          throw scopeErr;
        }
        throw e;
      }
    })().finally(() => {
      routeJobs.delete(id);
    });
    routeJobs.set(id, job);
    return job;
  },

  async loadIntraday(date: string, refresh = false): Promise<IntradayData> {
    if (!isTauriRuntime()) {
      return webFetch<IntradayData>(`/api/intraday/${date}`, {
        method: "POST",
        body: JSON.stringify({ refresh }),
      });
    }
    if (intradayJobs.has(date)) return intradayJobs.get(date)!;
    const job = (async () => {
      const cached = await storage<IntradayData | null>("intraday", { date });
      if (!refresh && cached && date < localDate()) {
        return { ...cached, cached: true };
      }
      const [stepsDoc, hrDoc, sedentaryDoc] = await Promise.all([
        collectAllPages("steps", "rollup", date, date),
        collectAllPages("heart-rate", "rollup", date, date),
        collectAllPages("sedentary-period", "list", date, date),
      ]);
      const intraday = normalizeIntraday(date, stepsDoc, hrDoc, sedentaryDoc) as IntradayData;
      await storage("saveIntraday", { date, intraday });
      return { ...intraday, cached: false };
    })().finally(() => {
      intradayJobs.delete(date);
    });
    intradayJobs.set(date, job);
    return job;
  },

  async loadSwim(id: string, refresh = false): Promise<SwimData> {
    if (!isTauriRuntime()) {
      return webFetch<SwimData>(`/api/workouts/${id}/swim`, {
        method: "POST",
        body: JSON.stringify({ refresh }),
      });
    }
    if (swimJobs.has(id)) return swimJobs.get(id)!;
    const job = (async () => {
      const { workout, cached } = await storage<{
        workout: WorkoutRecord;
        cached?: SwimData | null;
      }>("swim", { id });
      if (!refresh && cached && workout.updatedAt === cached.workoutUpdatedAt) {
        return { ...cached, cached: true };
      }
      const from = workout.date;
      const to = localDate(new Date(workout.end));
      const swimDoc = await collectAllPages("swim-lengths-data", "list", from, to);
      const swim = normalizeSwimLengths(workout, swimDoc) as SwimData;
      await storage("saveSwim", { id, swim });
      return { ...swim, cached: false };
    })().finally(() => {
      swimJobs.delete(id);
    });
    swimJobs.set(id, job);
    return job;
  },

  saveShareImage: (name: string, imageBase64: string): Promise<[string, boolean]> =>
    invoke("save_share_image", { name, image: imageBase64 }),

  openShareFolder: (): Promise<void> => invoke("open_share_folder"),
};

export const paceWindowActions: OverlayWindowActions = {
  startDragging: () => invoke("win_start_drag"),
  minimize: () => invoke("win_minimize"),
  toggleMaximize: () => invoke<boolean>("win_toggle_maximize"),
  close: () => invoke("win_close"),
};

export const paceCosSyncApi: CosSyncApi = {
  status: () => invoke("sync_status"),
  setupCreate: (req) => invoke("sync_setup_create", { req }),
  setupLink: (req) => invoke("sync_setup_link", { req }),
  generateShareCode: (syncPassword) =>
    invoke("sync_share_code_generate", { req: { sync_password: syncPassword } }),
  testConnection: () => invoke("sync_test_connection"),
  reconcile: () => invoke("sync_reconcile"),
  pollRemoteUpdate: () => invoke("sync_poll_remote_update"),
  resolveConflict: (action) => invoke("sync_resolve_conflict", { req: { action } }),
  setAutoPolicy: (req) => invoke("sync_set_auto_policy", { req }),
};

export const paceUpdateApi: UpdateApi = {
  check: () => invoke<UpdateInfo | null>("keep_update_check"),
  install: () => invoke<void>("keep_update_install"),
  openNotes: () => invoke<void>("keep_update_open_notes"),
  onProgress: (cb) => listen<UpdateProgress>("keep-update-progress", (e) => cb(e.payload)),
};
