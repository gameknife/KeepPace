export interface HealthDay {
  date: string;
  steps?: number | null;
  sleep?: number | null;
  rhr?: number | null;
  hrv?: number | null;
  spo2?: number | null;
  respiratoryRate?: number | null;
  azm?: number | null;
  distanceKm?: number | null;
  calories?: number | null;
  activeCalories?: number | null;
  heartRateAvg?: number | null;
  heartRateMin?: number | null;
  heartRateMax?: number | null;
}

export interface SleepRecord {
  id: string;
  date: string;
  start: string;
  end: string;
  minutes: number;
  isMain?: boolean;
  stages?: {
    deep?: number | null;
    light?: number | null;
    rem?: number | null;
    wake?: number | null;
  };
}

export interface WeightRecord {
  id: string;
  date: string;
  at: string;
  kg: number;
  notes?: string;
}

export interface WorkoutRecord {
  id: string;
  date: string;
  start: string;
  end: string;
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
  hasGps?: boolean | null;
}

export interface HealthNote {
  date: string;
  text: string;
  tags: string[];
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
  time?: string;
  lat: number;
  lon: number;
  altitudeM?: number | null;
  distanceM?: number | null;
  heartRate?: number | null;
  speedMps?: number | null;
}

export interface RouteData {
  pointCount: number;
  points: RoutePoint[];
  totalDistanceM?: number | null;
  cached?: boolean;
}

export type PaceView = "today" | "workouts" | "sleep" | "trends";
export type MapTone = "sage" | "minimal" | "original" | "night";
