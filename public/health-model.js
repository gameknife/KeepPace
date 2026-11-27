export const TIMEZONE = 'Asia/Singapore';
export const METRICS = ['steps', 'sleep', 'rhr', 'hrv'];
export const NOTE_TAGS = ['caffeine', 'exercise', 'light_meal', 'good_mood', 'late', 'tired', 'alcohol', 'unwell'];
export const DEFAULT_PREFERENCES = { stepsGoal: 10000, sleepGoal: 480, weightGoal: null, visibleMetrics: METRICS };
const number = value => value === undefined || value === null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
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

export function normalize(manifest, readType, hash = value => value) {
  const recordId = (point, fallback) => hash(point.name ?? fallback);
  if (!manifest.fetched_at || !Array.isArray(manifest.results)) throw new Error('Invalid snapshot manifest');
  const days = new Map();
  const sessions = [];
  const weights = [];
  const workouts = [];
  const getDay = date => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) throw new Error('Invalid observation date');
    if (!days.has(date)) days.set(date, { date });
    return days.get(date);
  };
  for (const result of manifest.results) {
    if (result.has_more) throw new Error('Snapshot has remaining pages');
    // Only the known export files are read. No manifest-controlled file paths.
    if (!['steps', 'heart-rate', 'daily-resting-heart-rate', 'daily-heart-rate-variability', 'sleep', 'weight', 'exercise'].includes(result.type)) continue;
    const document = readType(result.type);
    const points = document.dataPoints ?? document.rollupDataPoints ?? [];
    for (const point of points) {
      if (result.type === 'weight') {
        const weight = point.weight;
        const at = weight?.sampleTime?.physicalTime;
        const grams = number(weight?.weightGrams);
        if (at && grams !== null) weights.push({ id: recordId(point, `weight/${at}/${grams}`), date: localDate(at), at, kg: grams / 1000, notes: weight.notes ?? '', source: sourceInfo(point) });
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
  return { manifest, days: [...days.values()], sessions, weights, workouts };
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
  if (!Number.isInteger(value.stepsGoal) || value.stepsGoal < 1000 || value.stepsGoal > 100000 || !Number.isInteger(value.sleepGoal) || value.sleepGoal < 180 || value.sleepGoal > 720 || !Array.isArray(value.visibleMetrics) || !value.visibleMetrics.length || value.visibleMetrics.some(key => !METRICS.includes(key))) throw Object.assign(new Error('请检查目标值，并至少选择一张指标卡片。'), { status: 400 });
  return { stepsGoal: value.stepsGoal, sleepGoal: value.sleepGoal, weightGoal, visibleMetrics: [...new Set(value.visibleMetrics)] };
}

export function validateNote(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.date ?? '') || typeof value.text !== 'string' || value.text.length > 1000 || !Array.isArray(value.tags) || value.tags.some(tag => !NOTE_TAGS.includes(tag))) throw Object.assign(new Error('备注格式不正确。'), { status: 400 });
  return { date: value.date, text: value.text.trim(), tags: [...new Set(value.tags)], updatedAt: new Date().toISOString() };
}
