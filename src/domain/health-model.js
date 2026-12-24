export const TIMEZONE = 'Asia/Singapore';
export const METRICS = ['steps', 'sleep', 'rhr', 'hrv'];
export const NOTE_TAGS = ['caffeine', 'exercise', 'light_meal', 'good_mood', 'late', 'tired', 'alcohol', 'unwell'];
export const DEFAULT_PREFERENCES = { stepsGoal: 10000, sleepGoal: 480, weightGoal: null, azmWeeklyGoal: 150, visibleMetrics: METRICS };
const KNOWN_TYPES = new Set([
  'steps', 'heart-rate', 'daily-resting-heart-rate', 'daily-heart-rate-variability',
  'daily-sleep-temperature-derivations', 'daily-respiratory-rate', 'daily-oxygen-saturation',
  'active-zone-minutes', 'active-minutes', 'time-in-heart-rate-zone', 'daily-heart-rate-zones',
  'active-energy-burned', 'total-calories', 'distance',
  'sleep', 'weight', 'height', 'exercise',
]);
const number = value => value === undefined || value === null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
const round = (value, digits = 2) => value === null ? null : Math.round(value * 10 ** digits) / 10 ** digits;
const dateKey = parts => parts && `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
const durationSeconds = value => typeof value === 'string' && /^\d+(\.\d+)?s$/.test(value) ? Number(value.slice(0, -1)) : null;
const sourceInfo = point => {
  const method = point.dataSource?.recordingMethod ?? null;
  return {
    device: point.dataSource?.device?.displayName ?? null,
    platform: point.dataSource?.platform ?? null, method,
    label: ({ MANUAL: '手动录入', MANUALLY_ENTERED: '手动录入', ACTIVELY_MEASURED: '主动记录', PASSIVELY_MEASURED: '自动识别', DERIVED: '计算得到' })[method] ?? '来源未标明',
  };
};
export const localDate = (instant = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(instant));
const localHourOf = instant => Number(new Intl.DateTimeFormat('en-US', { timeZone: TIMEZONE, hour: 'numeric', hourCycle: 'h23' }).format(new Date(instant))) % 24;

export function normalize(manifest, readType, hash = value => value) {
  const recordId = (point, fallback) => hash(point.name ?? fallback);
  if (!manifest.fetched_at || !Array.isArray(manifest.results)) throw new Error('Invalid snapshot manifest');
  const days = new Map();
  const sessions = [];
  const weights = [];
  const heights = [];
  const workouts = [];
  const getDay = date => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) throw new Error('Invalid observation date');
    if (!days.has(date)) days.set(date, { date });
    return days.get(date);
  };
  for (const result of manifest.results) {
    if (result.has_more) throw new Error('Snapshot has remaining pages');
    // Only the known export files are read. No manifest-controlled file paths.
    if (!KNOWN_TYPES.has(result.type)) continue;
    const document = readType(result.type);
    const points = document.dataPoints ?? document.rollupDataPoints ?? [];
    for (const point of points) {
      if (result.type === 'weight') {
        const weight = point.weight;
        const at = weight?.sampleTime?.physicalTime;
        const grams = number(weight?.weightGrams);
        if (at && grams !== null) weights.push({ id: recordId(point, `weight/${at}/${grams}`), date: localDate(at), at, kg: grams / 1000, notes: weight.notes ?? '', source: sourceInfo(point) });
      }
      if (result.type === 'height') {
        const height = point.height;
        const at = height?.sampleTime?.physicalTime;
        const mm = number(height?.heightMillimeters);
        if (at && mm !== null && mm > 0) heights.push({ id: recordId(point, `height/${at}/${mm}`), date: localDate(at), at, cm: round(mm / 10, 1), source: sourceInfo(point) });
      }
      if (result.type === 'exercise') {
        const exercise = point.exercise;
        const start = exercise?.interval?.startTime, end = exercise?.interval?.endTime;
        if (!start || !end) continue;
        const metrics = exercise.metricsSummary ?? {};
        const elapsedSeconds = (Date.parse(end) - Date.parse(start)) / 1000;
        const activeSeconds = durationSeconds(exercise.activeDuration);
        const millimeters = number(metrics.distanceMillimeters);
        const distanceKm = millimeters === null ? null : millimeters / 1000000;
        const recordedPace = number(metrics.averagePaceSecondsPerMeter);
        const averagePaceSecondsPerKm = distanceKm > 0
          ? recordedPace > 0 ? recordedPace * 1000 : activeSeconds > 0 ? activeSeconds / distanceKm : null
          : null;
        workouts.push({
          id: recordId(point, `exercise/${start}/${end}/${exercise.exerciseType}`), date: localDate(start), start, end,
          googleId: /^\d+$/.test(point.name?.split('/').at(-1) ?? '') ? point.name.split('/').at(-1) : null,
          hasGps: typeof exercise.exerciseMetadata?.hasGps === 'boolean' ? exercise.exerciseMetadata.hasGps : null,
          updatedAt: exercise.updateTime ?? null,
          type: exercise.exerciseType ?? 'OTHER', name: exercise.displayName ?? '', notes: exercise.notes ?? '',
          activeSeconds, elapsedSeconds, distanceKm, averagePaceSecondsPerKm,
          calories: number(metrics.caloriesKcal), averageHeartRate: number(metrics.averageHeartRateBeatsPerMinute),
          steps: number(metrics.steps), activeZoneMinutes: number(metrics.activeZoneMinutes),
          heartRateZones: Object.fromEntries(Object.entries(metrics.heartRateZoneDurations ?? {}).map(([key, value]) => [key, durationSeconds(value)])),
          source: sourceInfo(point),
        });
      }
      if (result.type === 'steps') getDay(dateKey(point.civilStartTime?.date)).steps = number(point.steps?.countSum);
      if (result.type === 'heart-rate') Object.assign(getDay(dateKey(point.civilStartTime?.date)), {
        heartRateAvg: number(point.heartRate?.beatsPerMinuteAvg), heartRateMin: number(point.heartRate?.beatsPerMinuteMin), heartRateMax: number(point.heartRate?.beatsPerMinuteMax),
      });
      if (result.type === 'daily-resting-heart-rate') getDay(dateKey(point.dailyRestingHeartRate?.date)).rhr = number(point.dailyRestingHeartRate?.beatsPerMinute);
      if (result.type === 'daily-heart-rate-variability') getDay(dateKey(point.dailyHeartRateVariability?.date)).hrv = number(point.dailyHeartRateVariability?.averageHeartRateVariabilityMilliseconds);
      if (result.type === 'daily-sleep-temperature-derivations') {
        const temp = point.dailySleepTemperatureDerivations;
        const date = dateKey(temp?.date);
        const nightly = number(temp?.nightlyTemperatureCelsius);
        const baseline = number(temp?.baselineTemperatureCelsius);
        const stddev = number(temp?.relativeNightlyStddev30dCelsius);
        if (date && (nightly !== null || baseline !== null)) {
          Object.assign(getDay(date), {
            sleepTemp: round(nightly, 2),
            sleepTempBaseline: round(baseline, 2),
            sleepTempDelta: nightly !== null && baseline !== null ? round(nightly - baseline, 2) : null,
            sleepTempStddev: round(stddev, 2),
          });
        }
      }
      if (result.type === 'daily-respiratory-rate') {
        const rr = point.dailyRespiratoryRate;
        const date = dateKey(rr?.date);
        const bpm = number(rr?.breathsPerMinute);
        if (date && bpm !== null) getDay(date).respiratoryRate = round(bpm, 1);
      }
      if (result.type === 'daily-oxygen-saturation') {
        const ox = point.dailyOxygenSaturation;
        const date = dateKey(ox?.date);
        const avg = number(ox?.averagePercentage);
        if (date && avg !== null) {
          Object.assign(getDay(date), {
            spo2: round(avg, 1),
            spo2Min: round(number(ox?.lowerBoundPercentage), 1),
            spo2Max: round(number(ox?.upperBoundPercentage), 1),
          });
        }
      }
      if (result.type === 'active-zone-minutes') {
        const azm = point.activeZoneMinutes;
        const date = dateKey(point.civilStartTime?.date);
        if (date && azm) {
          const fatBurn = number(azm.sumInFatBurnHeartZone) ?? 0;
          const cardio = number(azm.sumInCardioHeartZone) ?? 0;
          const peak = number(azm.sumInPeakHeartZone) ?? 0;
          const hasAny = [azm.sumInFatBurnHeartZone, azm.sumInCardioHeartZone, azm.sumInPeakHeartZone].some(v => number(v) !== null);
          if (hasAny) {
            Object.assign(getDay(date), {
              azm: fatBurn + cardio + peak,
              azmZones: { fatBurn, cardio, peak },
            });
          }
        }
      }
      if (result.type === 'active-minutes') {
        const list = point.activeMinutes?.activeMinutesRollupByActivityLevel;
        const date = dateKey(point.civilStartTime?.date);
        if (date && Array.isArray(list) && list.length) {
          const map = {};
          for (const item of list) {
            const mins = number(item.activeMinutesSum);
            if (item.activityLevel && mins !== null) map[item.activityLevel] = mins;
          }
          if (Object.keys(map).length) {
            Object.assign(getDay(date), {
              activeMinutes: map,
              activeMinutesMvpa: (map.MODERATE ?? 0) + (map.VIGOROUS ?? 0),
            });
          }
        }
      }
      if (result.type === 'time-in-heart-rate-zone') {
        const list = point.timeInHeartRateZone?.timeInHeartRateZones;
        const date = dateKey(point.civilStartTime?.date);
        if (date && Array.isArray(list) && list.length) {
          const zones = {};
          for (const item of list) {
            const secs = durationSeconds(item.duration);
            if (item.heartRateZone && secs !== null) zones[item.heartRateZone] = secs;
          }
          if (Object.keys(zones).length) getDay(date).hrZoneSeconds = zones;
        }
      }
      if (result.type === 'daily-heart-rate-zones') {
        const hz = point.dailyHeartRateZones;
        const date = dateKey(hz?.date);
        if (date && Array.isArray(hz?.heartRateZones) && hz.heartRateZones.length) {
          const bounds = {};
          for (const z of hz.heartRateZones) {
            const min = number(z.minBeatsPerMinute), max = number(z.maxBeatsPerMinute);
            if (z.heartRateZoneType && min !== null && max !== null) bounds[z.heartRateZoneType] = [min, max];
          }
          if (Object.keys(bounds).length) getDay(date).hrZoneBounds = bounds;
        }
      }
      if (result.type === 'active-energy-burned') {
        const date = dateKey(point.civilStartTime?.date);
        const kcal = number(point.activeEnergyBurned?.kcalSum);
        if (date && kcal !== null) getDay(date).activeCalories = Math.round(kcal);
      }
      if (result.type === 'total-calories') {
        const date = dateKey(point.civilStartTime?.date);
        const kcal = number(point.totalCalories?.kcalSum);
        if (date && kcal !== null) getDay(date).totalCalories = Math.round(kcal);
      }
      if (result.type === 'distance') {
        const date = dateKey(point.civilStartTime?.date);
        const mm = number(point.distance?.millimetersSum);
        if (date && mm !== null) getDay(date).distanceKm = round(mm / 1000000, 3);
      }
      if (result.type === 'sleep') {
        const sleep = point.sleep;
        if (!sleep?.interval?.startTime || !sleep.interval.endTime) continue;
        const date = localDate(sleep.interval.endTime);
        getDay(date);
        const stages = (sleep.stages ?? []).map(stage => ({ start: stage.startTime, end: stage.endTime, type: stage.type }));
        const summary = Object.fromEntries((sleep.summary?.stagesSummary ?? []).map(stage => [stage.type, number(stage.minutes)]));
        sessions.push({
          id: recordId(point, `${sleep.interval.startTime}/${sleep.interval.endTime}`),
          date, start: sleep.interval.startTime, end: sleep.interval.endTime,
          main: sleep.metadata?.mainSleep === true, nap: sleep.metadata?.nap === true,
          minutes: number(sleep.summary?.minutesAsleep), awake: number(sleep.summary?.minutesAwake),
          inBed: number(sleep.summary?.minutesInSleepPeriod), summary, stages,
          shortAwakenings: (sleep.shortAwakenings ?? []).map(stage => ({ start: stage.startTime, end: stage.endTime })),
          source: point.dataSource?.device?.displayName ?? 'Google Health',
        });
      }
    }
  }
  return { manifest, days: [...days.values()], sessions, weights, heights, workouts };
}

export function normalizeIntraday(date, stepsDoc, hrDoc, sedentaryDoc) {
  const byHour = Array.from({ length: 24 }, (_, hour) => ({ hour, steps: null, hrAvg: null, hrMin: null, hrMax: null }));
  for (const point of stepsDoc?.rollupDataPoints ?? []) {
    if (!point.startTime || localDate(point.startTime) !== date) continue;
    const h = localHourOf(point.startTime);
    const count = number(point.steps?.countSum);
    if (count !== null) byHour[h].steps = count;
  }
  for (const point of hrDoc?.rollupDataPoints ?? []) {
    if (!point.startTime || localDate(point.startTime) !== date) continue;
    const h = localHourOf(point.startTime);
    const avg = number(point.heartRate?.beatsPerMinuteAvg);
    const min = number(point.heartRate?.beatsPerMinuteMin);
    const max = number(point.heartRate?.beatsPerMinuteMax);
    if (avg !== null) byHour[h].hrAvg = round(avg, 1);
    if (min !== null) byHour[h].hrMin = round(min, 0);
    if (max !== null) byHour[h].hrMax = round(max, 0);
  }
  const sedentary = [];
  for (const point of sedentaryDoc?.dataPoints ?? []) {
    const interval = point.sedentaryPeriod?.interval;
    const start = interval?.startTime, end = interval?.endTime;
    if (!start || !end) continue;
    if (localDate(start) !== date && localDate(end) !== date) continue;
    const minutes = Math.round((Date.parse(end) - Date.parse(start)) / 60000);
    if (minutes > 0) sedentary.push({ start, end, minutes });
  }
  sedentary.sort((a, b) => a.start.localeCompare(b.start));
  const totalSedentaryMinutes = sedentary.reduce((sum, item) => sum + item.minutes, 0);
  const longestSedentaryMinutes = sedentary.reduce((best, item) => Math.max(best, item.minutes), 0);
  return {
    date,
    hours: byHour,
    sedentary,
    totalSedentaryMinutes,
    longestSedentaryMinutes,
    fetchedAt: new Date().toISOString(),
  };
}

export function normalizeSwimLengths(workout, swimDoc) {
  const startMs = Date.parse(workout.start) - 120000;
  const endMs = Date.parse(workout.end) + 120000;
  const raw = [];
  for (const point of swimDoc?.dataPoints ?? []) {
    const item = point.swimLengthsData;
    const start = item?.interval?.startTime, end = item?.interval?.endTime;
    if (!start || !end) continue;
    const s = Date.parse(start), e = Date.parse(end);
    if (!Number.isFinite(s) || !Number.isFinite(e) || e < startMs || s > endMs) continue;
    const seconds = round((e - s) / 1000, 1);
    const strokeCount = number(item.strokeCount);
    const strokeType = item.swimStrokeType ?? item.strokeType ?? null;
    if (seconds > 0) raw.push({ start, end, seconds, strokeCount, strokeType });
  }
  raw.sort((a, b) => a.start.localeCompare(b.start));
  const lengths = raw.map((item, idx) => ({ index: idx + 1, ...item }));
  const lengthCount = lengths.length;
  const totalSeconds = lengths.reduce((sum, item) => sum + item.seconds, 0);
  const strokes = lengths.map(item => item.strokeCount).filter(v => v !== null);
  const totalStrokes = strokes.length ? strokes.reduce((sum, v) => sum + v, 0) : null;
  const strokeTypes = {};
  for (const item of lengths) {
    if (item.strokeType) strokeTypes[item.strokeType] = (strokeTypes[item.strokeType] ?? 0) + 1;
  }
  return {
    workoutId: workout.id,
    workoutUpdatedAt: workout.updatedAt ?? null,
    lengths,
    lengthCount,
    totalSeconds: round(totalSeconds, 1),
    avgSecondsPerLength: lengthCount ? round(totalSeconds / lengthCount, 1) : null,
    totalStrokes,
    avgStrokesPerLength: strokes.length ? round(totalStrokes / strokes.length, 1) : null,
    strokeTypes,
    fetchedAt: new Date().toISOString(),
  };
}

export function addSleepTotals(days, sleep) {
  for (const day of days) {
    const sessions = sleep.filter(session => session.date === day.date);
    const main = sessions.filter(session => session.main).sort((a, b) => (b.minutes ?? -1) - (a.minutes ?? -1))[0];
    day.sleep = main?.minutes ?? null;
    day.nap = sessions.filter(session => session.nap).reduce((sum, session) => sum + (session.minutes ?? 0), 0);
  }
}

export function validatePreferences(value) {
  let weightGoal = null;
  if (value.weightGoal !== undefined && value.weightGoal !== null && value.weightGoal !== '') {
    const parsed = Number(value.weightGoal);
    if (!Number.isFinite(parsed) || parsed < 25 || parsed > 300) throw Object.assign(new Error('目标体重需在 25–300 kg 之间。'), { status: 400 });
    weightGoal = Math.round(parsed * 10) / 10;
  }
  let azmWeeklyGoal = DEFAULT_PREFERENCES.azmWeeklyGoal;
  if (value.azmWeeklyGoal !== undefined && value.azmWeeklyGoal !== null && value.azmWeeklyGoal !== '') {
    const parsed = Number(value.azmWeeklyGoal);
    if (!Number.isInteger(parsed) || parsed < 10 || parsed > 2000) throw Object.assign(new Error('每周活跃区间目标需在 10–2000 分钟之间。'), { status: 400 });
    azmWeeklyGoal = parsed;
  }
  if (!Number.isInteger(value.stepsGoal) || value.stepsGoal < 1000 || value.stepsGoal > 100000 || !Number.isInteger(value.sleepGoal) || value.sleepGoal < 180 || value.sleepGoal > 720 || !Array.isArray(value.visibleMetrics) || !value.visibleMetrics.length || value.visibleMetrics.some(key => !METRICS.includes(key))) throw Object.assign(new Error('请检查目标值，并至少选择一张指标卡片。'), { status: 400 });
  return { stepsGoal: value.stepsGoal, sleepGoal: value.sleepGoal, weightGoal, azmWeeklyGoal, visibleMetrics: [...new Set(value.visibleMetrics)] };
}

export function validateNote(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.date ?? '') || typeof value.text !== 'string' || value.text.length > 1000 || !Array.isArray(value.tags) || value.tags.some(tag => !NOTE_TAGS.includes(tag))) throw Object.assign(new Error('备注格式不正确。'), { status: 400 });
  return { date: value.date, text: value.text.trim(), tags: [...new Set(value.tags)], updatedAt: new Date().toISOString() };
}
