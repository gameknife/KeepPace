export interface HealthDay {
  date: string;
  steps?: number | null;
  sleep?: number | null;
  nap?: number | null;
  rhr?: number | null;
  hrv?: number | null;
  spo2?: number | null;
  spo2Min?: number | null;
  spo2Max?: number | null;
  respiratoryRate?: number | null;
  sleepTemp?: number | null;
  sleepTempBaseline?: number | null;
  sleepTempDelta?: number | null;
  sleepTempStddev?: number | null;
  azm?: number | null;
  azmZones?: {
    fatBurn?: number;
    cardio?: number;
    peak?: number;
  } | null;
  activeMinutes?: Record<string, number> | null;
  activeMinutesMvpa?: number | null;
  hrZoneSeconds?: Record<string, number> | null;
  hrZoneBounds?: Record<string, [number, number]> | null;
  distanceKm?: number | null;
  totalCalories?: number | null;
  calories?: number | null;
  activeCalories?: number | null;
  heartRateAvg?: number | null;
  heartRateMin?: number | null;
  heartRateMax?: number | null;
}

export interface SleepStageSegment {
  start: string;
  end: string;
  type: "AWAKE" | "REM" | "LIGHT" | "DEEP" | string;
}

export interface SleepRecord {
  id: string;
  date: string;
  start: string;
  end: string;
  main?: boolean;
  nap?: boolean;
  minutes?: number | null;
  awake?: number | null;
  inBed?: number | null;
  summary?: Record<string, number | null>;
  stages?: SleepStageSegment[];
  shortAwakenings?: Array<{ start: string; end: string }>;
  source?: string;
}

export interface SourceInfo {
  device?: string | null;
  platform?: string | null;
  method?: string | null;
  label: string;
}

export interface WeightRecord {
  id: string;
  date: string;
  at: string;
  kg: number;
  notes?: string;
  source?: SourceInfo;
}

export interface WorkoutRecord {
  id: string;
  date: string;
  start: string;
  end: string;
  updatedAt?: string | null;
  type: string;
  name?: string;
  notes?: string;
  activeSeconds?: number | null;
  elapsedSeconds?: number | null;
  distanceKm?: number | null;
  averagePaceSecondsPerKm?: number | null;
  calories?: number | null;
  averageHeartRate?: number | null;
  steps?: number | null;
  activeZoneMinutes?: number | null;
  heartRateZones?: Record<string, number | null>;
  hasGps?: boolean | null;
  source?: SourceInfo;
}

export interface HealthNote {
  date: string;
  text: string;
  tags: string[];
  updatedAt?: string;
}

export interface HealthPreferences {
  stepsGoal: number;
  sleepGoal: number;
  weightGoal: number | null;
  azmWeeklyGoal: number;
  visibleMetrics: string[];
}

export interface FitbitSyncState {
  running: boolean;
  kind: string | null;
  days?: number;
  error: string | null;
  finishedAt: string | null;
}

export interface HealthDashboard {
  days: HealthDay[];
  sleep: SleepRecord[];
  weights: WeightRecord[];
  latestHeightCm: number | null;
  workouts: WorkoutRecord[];
  cachedRouteIds: string[];
  cachedSwimIds: string[];
  notes: HealthNote[];
  preferences: HealthPreferences;
  lastSync: string | null;
  snapshotCount: number;
  connected: boolean;
  timezone: string;
  today: string;
  autoSyncEligible: boolean;
  sync: FitbitSyncState;
}

export interface RoutePoint {
  time: string;
  latitude: number;
  longitude: number;
  segment: number;
  altitude?: number | null;
  distance?: number | null;
  heartRate?: number | null;
  speed?: number | null;
}

export interface RouteData {
  pointCount: number;
  totalTrackpoints?: number;
  distanceMeters?: number;
  segmentCount?: number;
  points: RoutePoint[];
  workoutUpdatedAt?: string | null;
  fetchedAt?: string;
  cached?: boolean;
}

export interface IntradayHour {
  hour: number;
  steps: number | null;
  hrAvg: number | null;
  hrMin: number | null;
  hrMax: number | null;
}

export interface IntradaySedentary {
  start: string;
  end: string;
  minutes: number;
}

export interface IntradayData {
  date: string;
  hours: IntradayHour[];
  sedentary: IntradaySedentary[];
  totalSedentaryMinutes: number;
  longestSedentaryMinutes: number;
  fetchedAt?: string;
  cached?: boolean;
}

export interface SwimLength {
  index: number;
  start: string;
  end: string;
  seconds: number;
  strokeCount: number | null;
  strokeType: string | null;
}

export interface SwimData {
  workoutId: string;
  workoutUpdatedAt?: string | null;
  lengths: SwimLength[];
  lengthCount: number;
  totalSeconds: number;
  avgSecondsPerLength: number | null;
  totalStrokes: number | null;
  avgStrokesPerLength: number | null;
  strokeTypes: Record<string, number>;
  fetchedAt?: string;
  cached?: boolean;
}

export type PaceView = "today" | "workouts" | "sleep" | "trends";
export type MapTone = "sage" | "minimal" | "original" | "night";
export type RangeChoice = 7 | 30 | 90 | "custom";
export type MetricKey = "steps" | "sleep" | "rhr" | "hrv";

export type ShareRequest =
  | { kind: "trend"; metric: string; from?: string; to?: string }
  | { kind: "route"; workout: WorkoutRecord; route: RouteData }
  | { kind: "heatmap"; metric: string; scope: string };
