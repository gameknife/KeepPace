import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const root = mkdtempSync(path.join(tmpdir(), 'personal-health-ui-'));
const directory = path.join(root, 'data', 'fixture');
mkdirSync(directory, { recursive: true });
const steps = [], rhr = [], hrv = [], heart = [], sleep = [];
for (let index = 0; index < 7; index++) {
  const date = new Date(Date.UTC(2026, 9, 29 + index));
  const parts = { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
  const key = date.toISOString().slice(0, 10);
  steps.push({ civilStartTime: { date: parts }, steps: { countSum: String(7000 + index * 500) } });
  rhr.push({ dailyRestingHeartRate: { date: parts, beatsPerMinute: String(75 - index) } });
  hrv.push({ dailyHeartRateVariability: { date: parts, averageHeartRateVariabilityMilliseconds: 25 + index } });
  heart.push({ civilStartTime: { date: parts }, heartRate: { beatsPerMinuteAvg: 80, beatsPerMinuteMin: 50, beatsPerMinuteMax: 130 } });
  sleep.push({ name: `sleep-${index}`, sleep: { interval: { startTime: `${key}T00:00:00Z`, endTime: `${key}T07:00:00Z` }, metadata: { mainSleep: true }, summary: { minutesAsleep: '390', minutesAwake: '30', minutesInSleepPeriod: '420', stagesSummary: [{ type: 'DEEP', minutes: '60' }, { type: 'LIGHT', minutes: '240' }, { type: 'REM', minutes: '90' }, { type: 'AWAKE', minutes: '30' }] }, stages: [{ startTime: `${key}T00:00:00Z`, endTime: `${key}T03:00:00Z`, type: 'LIGHT' }, { startTime: `${key}T03:00:00Z`, endTime: `${key}T04:00:00Z`, type: 'DEEP' }, { startTime: `${key}T04:00:00Z`, endTime: `${key}T07:00:00Z`, type: 'REM' }] } });
}
const weight = [
  { name: 'w1', dataSource: { recordingMethod: 'MANUAL' }, weight: { sampleTime: { physicalTime: '2026-10-28T23:00:00Z' }, weightGrams: 70300 } },
  { name: 'w2', dataSource: { recordingMethod: 'MANUAL' }, weight: { sampleTime: { physicalTime: '2026-11-03T23:00:00Z' }, weightGrams: 69200, notes: '晨起测量' } },
  { name: 'w3', dataSource: { recordingMethod: 'MANUAL' }, weight: { sampleTime: { physicalTime: '2026-11-04T00:00:00Z' }, weightGrams: 69100 } },
];
const exercise = [
  { name: 'e3', dataSource: { recordingMethod: 'MANUAL' }, exercise: { exerciseType: 'OTHER', displayName: '自定义训练', interval: { startTime: '2026-11-02T04:00:00Z', endTime: '2026-11-02T04:15:00Z' }, activeDuration: '900s', metricsSummary: {} } },
  { name: 'e1', dataSource: { recordingMethod: 'MANUAL' }, exercise: { exerciseType: 'WALKING', displayName: '步行', interval: { startTime: '2026-11-04T04:00:00Z', endTime: '2026-11-04T05:00:00Z' }, activeDuration: '1800.125s', metricsSummary: { distanceMillimeters: 2500000, caloriesKcal: 199, averageHeartRateBeatsPerMinute: '129', heartRateZoneDurations: { moderateTime: '1200s', vigorousTime: '60s' } }, notes: '午间步行' } },
  { name: 'e2', dataSource: { recordingMethod: 'PASSIVELY_MEASURED' }, exercise: { exerciseType: 'BIKING', displayName: '骑行', interval: { startTime: '2026-11-03T04:00:00Z', endTime: '2026-11-03T04:10:00Z' }, activeDuration: '600s', metricsSummary: {} } },
];
const documents = { steps: { rollupDataPoints: steps }, 'heart-rate': { rollupDataPoints: heart }, 'daily-resting-heart-rate': { dataPoints: rhr }, 'daily-heart-rate-variability': { dataPoints: hrv }, sleep: { dataPoints: sleep }, weight: { dataPoints: weight }, exercise: { dataPoints: exercise } };
for (const [type, data] of Object.entries(documents)) writeFileSync(path.join(directory, type + '.json'), JSON.stringify(data));
writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify({ fetched_at: '2026-11-04T08:00:00Z', from: '2026-10-29', to_inclusive: '2026-11-04', results: Object.keys(documents).map(type => ({ type, has_more: false })) }));
process.env.PORT = '4318';
process.env.PERSONAL_HEALTH_DATA_ROOT = root;
const { HealthStore } = await import('../server/store.mjs');
const fixtureStore = new HealthStore(root);
fixtureStore.importExports();
const fixtureWalk = fixtureStore.dashboard().workouts.find(workout => workout.type === 'WALKING');
fixtureStore.saveRoute(fixtureWalk.id, {
  workoutUpdatedAt: fixtureWalk.updatedAt, fetchedAt: '2026-11-04T09:00:00Z', pointCount: 3, totalTrackpoints: 3, distanceMeters: 30, segmentCount: 1,
  points: [
    { time: '2026-11-04T04:00:00Z', latitude: 1.3, longitude: 103.8, distance: 0, heartRate: 100, segment: 0 },
    { time: '2026-11-04T04:00:10Z', latitude: 1.3001, longitude: 103.8001, distance: 15, heartRate: 120, segment: 0 },
    { time: '2026-11-04T04:00:20Z', latitude: 1.3002, longitude: 103.8, distance: 30, heartRate: 128, segment: 0 },
  ],
});
fixtureStore.close();
process.on('exit', () => { try { rmSync(root, { recursive: true, force: true }); } catch {} });
await import('../server/index.mjs');
