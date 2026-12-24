import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { HealthStore, normalizeSnapshot, localDate } from '../legacy/server/store.mjs';

function snapshot(root, id, fetchedAt, { steps = [], hrv = [], sleep = [], weight = [], exercise = [], more = false } = {}) {
  const directory = path.join(root, 'data', id);
  mkdirSync(directory, { recursive: true });
  const types = [['steps', { rollupDataPoints: steps }], ['daily-heart-rate-variability', { dataPoints: hrv }], ['sleep', { dataPoints: sleep }], ['weight', { dataPoints: weight }], ['exercise', { dataPoints: exercise }]];
  for (const [type, data] of types) writeFileSync(path.join(directory, type + '.json'), JSON.stringify(data));
  writeFileSync(path.join(directory, 'manifest.json'), '\uFEFF' + JSON.stringify({ fetched_at: fetchedAt, from: '2026-11-03', to_inclusive: '2026-11-04', results: types.map(([type]) => ({ type, has_more: more })) }));
  return directory;
}
const steps = (day, value) => ({ civilStartTime: { date: { year: 2026, month: 11, day } }, steps: { countSum: value } });
const sleep = (id, start, end, minutes, main = true) => ({ name: id, dataSource: { device: { displayName: 'Fitbit Air' } }, sleep: { interval: { startTime: start, endTime: end }, metadata: { mainSleep: main, nap: !main }, summary: { minutesAsleep: String(minutes), stagesSummary: [] }, stages: [] } });

test('sleep belongs to its Singapore wake date; stages and naps stay separate', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'personal-health-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const directory = snapshot(root, 'a', '2026-11-04T08:00:00Z', { sleep: [sleep('main', '2026-11-03T16:00:00Z', '2026-11-03T23:00:00Z', 390), sleep('nap', '2026-11-04T05:00:00Z', '2026-11-04T05:30:00Z', 25, false)] });
  assert.equal(localDate('2026-11-03T23:00:00Z'), '2026-11-04');
  assert.equal(normalizeSnapshot(directory).sessions.length, 2);
  const store = new HealthStore(root, ':memory:'); t.after(() => store.close());
  store.importExports();
  const day = store.dashboard().days[0];
  assert.equal(day.sleep, 390); assert.equal(day.nap, 25); assert.equal(day.steps, undefined);
});

test('manual weight measurements retain every time and source, with grams converted to kg', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'personal-health-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  snapshot(root, 'body', '2026-11-04T09:00:00Z', { weight: [
    { name: 'weight-1', dataSource: { platform: 'FITBIT', recordingMethod: 'MANUAL' }, weight: { sampleTime: { physicalTime: '2026-11-03T23:00:00Z' }, weightGrams: 69200, notes: '晨起' } },
    { name: 'weight-2', dataSource: { recordingMethod: 'MANUAL' }, weight: { sampleTime: { physicalTime: '2026-11-04T00:00:00Z' }, weightGrams: 69100 } },
  ] });
  const store = new HealthStore(root, ':memory:'); t.after(() => store.close());
  store.importExports(); store.importExports();
  const data = store.dashboard();
  assert.equal(data.weights.length, 2); assert.equal(data.weights[0].kg, 69.2);
  assert.equal(data.weights[0].date, '2026-11-04'); assert.equal(data.weights[0].source.label, '手动录入');
  assert.equal(data.weights[0].source.device, null); assert.equal(data.weights[0].notes, '晨起');
  assert.equal(data.weights.at(-1).kg, 69.1); assert.equal(data.days.length, 0);
});

test('workouts preserve active time separately from elapsed time and keep unavailable metrics null', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'personal-health-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  snapshot(root, 'exercise', '2026-11-04T09:00:00Z', { exercise: [{ name: 'users/me/dataTypes/exercise/dataPoints/123', dataSource: { recordingMethod: 'ACTIVELY_MEASURED' }, exercise: {
    exerciseType: 'WALKING', displayName: '步行', exerciseMetadata: { hasGps: true }, interval: { startTime: '2026-11-04T04:00:00Z', endTime: '2026-11-04T05:00:00Z' }, activeDuration: '1800.125s', metricsSummary: { distanceMillimeters: 2500000, averageHeartRateBeatsPerMinute: '129' },
  } }] });
  const store = new HealthStore(root, ':memory:'); t.after(() => store.close());
  store.importExports(); store.importExports();
  const workouts = store.dashboard().workouts;
  assert.equal(workouts.length, 1); assert.equal(workouts[0].activeSeconds, 1800.125);
  assert.equal(workouts[0].elapsedSeconds, 3600); assert.equal(workouts[0].distanceKm, 2.5);
  assert.equal(workouts[0].averagePaceSecondsPerKm, 1800.125 / 2.5);
  assert.equal(workouts[0].averageHeartRate, 129); assert.equal(workouts[0].calories, null);
  assert.equal(workouts[0].source.label, '主动记录');
  assert.equal(workouts[0].hasGps, true); assert.equal('googleId' in workouts[0], false);
  assert.equal(store.workout(workouts[0].id).googleId, '123');
  store.saveRoute(workouts[0].id, { points: [], pointCount: 0 });
  assert.equal(store.route(workouts[0].id).pointCount, 0);
  assert.deepEqual(store.dashboard().cachedRouteIds, []);
  store.saveRoute(workouts[0].id, { points: [{ latitude: 1, longitude: 103 }], pointCount: 1 });
  assert.deepEqual(store.dashboard().cachedRouteIds, [workouts[0].id]);
});

test('average pace prefers the recorded active pace and needs a positive distance', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'personal-health-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const records = [
    { distanceMillimeters: 2500000, averagePaceSecondsPerMeter: 0.5 },
    { distanceMillimeters: 2500000, averagePaceSecondsPerMeter: 0 },
    { distanceMillimeters: 0, averagePaceSecondsPerMeter: 0.5 },
    { averagePaceSecondsPerMeter: 0.5 },
  ];
  const directory = snapshot(root, 'pace', '2026-11-04T09:00:00Z', { exercise: records.map((metricsSummary, index) => ({ name: `pace-${index}`, exercise: {
    interval: { startTime: '2026-11-04T04:00:00Z', endTime: '2026-11-04T05:00:00Z' }, activeDuration: '1800s', metricsSummary,
  } })) });
  assert.deepEqual(normalizeSnapshot(directory).workouts.map(record => record.averagePaceSecondsPerKm), [500, 720, null, null]);
  writeFileSync(path.join(directory, 'exercise.json'), JSON.stringify({ dataPoints: [{ name: 'missing-active', exercise: { interval: { startTime: '2026-11-04T04:00:00Z', endTime: '2026-11-04T05:00:00Z' }, metricsSummary: { distanceMillimeters: 2500000 } } }] }));
  assert.equal(normalizeSnapshot(directory).workouts[0].averagePaceSecondsPerKm, null);
});

test('upgraded parser backfills newly supported records without duplicating snapshots or losing notes', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'personal-health-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const directory = snapshot(root, 'old-import', '2026-11-04T09:00:00Z');
  const store = new HealthStore(root, ':memory:'); t.after(() => store.close());
  store.importExports(); store.saveNote({ date: '2026-11-04', text: '保留备注', tags: [] });
  writeFileSync(path.join(directory, 'weight.json'), JSON.stringify({ dataPoints: [{ name: 'imported-before-feature', weight: { sampleTime: { physicalTime: '2026-11-04T00:00:00Z' }, weightGrams: 70000 } }] }));
  store.db.exec('UPDATE snapshots SET parser_version = 1');
  store.importExports();
  assert.equal(store.dashboard().weights.length, 1); assert.equal(store.dashboard().snapshotCount, 1);
  assert.equal(store.dashboard().notes[0].text, '保留备注');
});

test('true zero is kept, missing data stays absent, duplicate imports are idempotent', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'personal-health-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  snapshot(root, 'a', '2026-11-04T08:00:00Z', { steps: [steps(3, '0'), steps(4, '100')] });
  const store = new HealthStore(root, ':memory:'); t.after(() => store.close());
  assert.equal(store.importExports().imported, 1); assert.equal(store.importExports().imported, 0);
  assert.equal(store.dashboard().days[0].steps, 0); assert.equal(store.dashboard().days[0].hrv, undefined);
  assert.equal(store.dashboard().snapshotCount, 1);
});

test('late-arriving older snapshots cannot overwrite newer readings; incomplete exports do not import', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'personal-health-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = new HealthStore(root, ':memory:'); t.after(() => store.close());
  snapshot(root, 'new', '2026-11-04T09:00:00Z', { steps: [steps(4, '1000')] }); store.importExports();
  snapshot(root, 'old', '2026-11-04T08:00:00Z', { steps: [steps(4, '500')] }); store.importExports();
  snapshot(root, 'incomplete', '2026-11-04T10:00:00Z', { steps: [steps(4, '9999')], more: true });
  assert.equal(store.importExports().skipped, 1); assert.equal(store.dashboard().days[0].steps, 1000);
});

test('preferences and notes persist; unrecognized preference keys are not stored', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'personal-health-'));
  let reopened;
  t.after(() => { reopened?.close(); rmSync(root, { recursive: true, force: true }); });
  const store = new HealthStore(root);
  store.savePreferences({ stepsGoal: 8000, sleepGoal: 450, weightGoal: 65.5, visibleMetrics: ['steps', 'sleep'], arbitrary: 'ignored' });
  store.saveNote({ date: '2026-11-04', text: '  下午散步  ', tags: ['exercise', 'good_mood'] }); store.close();
  reopened = new HealthStore(root);
  assert.equal(reopened.preferences().stepsGoal, 8000); assert.equal(reopened.preferences().weightGoal, 65.5); assert.equal(reopened.preferences().arbitrary, undefined);
  assert.equal(reopened.dashboard().notes[0].text, '下午散步');
  assert.deepEqual(reopened.dashboard().notes[0].tags, ['exercise', 'good_mood']);
  assert.throws(() => reopened.savePreferences({ stepsGoal: 8000, sleepGoal: 450, visibleMetrics: [] }));
  assert.throws(() => reopened.savePreferences({ stepsGoal: 8000, sleepGoal: 450, weightGoal: 10, visibleMetrics: ['steps'] }));
});

test('Phase 1-3 data types normalize and cache intraday & swim details cleanly', async t => {
  const { normalizeIntraday, normalizeSwimLengths } = await import('../src/domain/health-model.js');
  const root = mkdtempSync(path.join(tmpdir(), 'personal-health-phase123-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'data', 'p123');
  mkdirSync(dir, { recursive: true });
  const docs = {
    'daily-sleep-temperature-derivations': { dataPoints: [{ dailySleepTemperatureDerivations: { date: { year: 2026, month: 11, day: 28 }, nightlyTemperatureCelsius: 33.4, baselineTemperatureCelsius: 32.9, relativeNightlyStddev30dCelsius: 0.4 } }] },
    'daily-respiratory-rate': { dataPoints: [{ dailyRespiratoryRate: { date: { year: 2026, month: 11, day: 28 }, breathsPerMinute: 12.6 } }] },
    'daily-oxygen-saturation': { dataPoints: [{ dailyOxygenSaturation: { date: { year: 2026, month: 11, day: 28 }, averagePercentage: 96.4, lowerBoundPercentage: 93.1, upperBoundPercentage: 100 } }] },
    'active-zone-minutes': { rollupDataPoints: [{ civilStartTime: { date: { year: 2026, month: 11, day: 28 } }, activeZoneMinutes: { sumInFatBurnHeartZone: '12', sumInCardioHeartZone: '8', sumInPeakHeartZone: '2' } }] },
    'active-energy-burned': { rollupDataPoints: [{ civilStartTime: { date: { year: 2026, month: 11, day: 28 } }, activeEnergyBurned: { kcalSum: 482.6 } }] },
    'total-calories': { rollupDataPoints: [{ civilStartTime: { date: { year: 2026, month: 11, day: 28 } }, totalCalories: { kcalSum: 2510.2 } }] },
    'distance': { rollupDataPoints: [{ civilStartTime: { date: { year: 2026, month: 11, day: 28 } }, distance: { millimetersSum: '6420000' } }] },
    'height': { dataPoints: [{ name: 'h1', height: { heightMillimeters: '1770', sampleTime: { physicalTime: '2026-07-19T06:56:34Z' } } }] },
  };
  for (const [k, v] of Object.entries(docs)) writeFileSync(path.join(dir, `${k}.json`), JSON.stringify(v));
  writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({
    fetched_at: '2026-11-29T01:00:00Z', from: '2026-11-28', to_inclusive: '2026-11-28',
    results: Object.keys(docs).map(type => ({ type, has_more: false })),
  }));
  const store = new HealthStore(root, ':memory:'); t.after(() => store.close());
  store.importExports();
  const dash = store.dashboard();
  assert.equal(dash.latestHeightCm, 177);
  const day = dash.days.find(d => d.date === '2026-11-28');
  assert.equal(day.sleepTempDelta, 0.5);
  assert.equal(day.respiratoryRate, 12.6);
  assert.equal(day.spo2, 96.4);
  assert.equal(day.azm, 22);
  assert.equal(day.activeCalories, 483);
  assert.equal(day.totalCalories, 2510);
  assert.equal(day.distanceKm, 6.42);

  const intra = normalizeIntraday(
    '2026-11-28',
    { rollupDataPoints: [{ startTime: '2026-11-28T01:00:00Z', steps: { countSum: '1200' } }] },
    { rollupDataPoints: [{ startTime: '2026-11-28T01:00:00Z', heartRate: { beatsPerMinuteAvg: 72.4, beatsPerMinuteMin: 61, beatsPerMinuteMax: 92 } }] },
    { dataPoints: [{ sedentaryPeriod: { interval: { startTime: '2026-11-28T06:00:00Z', endTime: '2026-11-28T06:45:00Z' } } }] },
  );
  store.saveIntraday('2026-11-28', intra);
  assert.equal(store.intraday('2026-11-28').hours[9].steps, 1200);
  assert.equal(store.intraday('2026-11-28').longestSedentaryMinutes, 45);

  const swim = normalizeSwimLengths(
    { id: 'w1', start: '2026-11-19T00:20:00Z', end: '2026-11-19T00:30:00Z', updatedAt: 'u1' },
    { dataPoints: [
      { swimLengthsData: { interval: { startTime: '2026-11-19T00:24:47Z', endTime: '2026-11-19T00:25:02Z' }, strokeCount: '5' } },
      { swimLengthsData: { interval: { startTime: '2026-11-19T00:26:00Z', endTime: '2026-11-19T00:26:14Z' }, strokeCount: '5' } },
    ] },
  );
  store.saveSwim('w1', swim);
  assert.equal(store.swim('w1').lengthCount, 2);
  assert.equal(store.swim('w1').totalStrokes, 10);
  assert.deepEqual(store.dashboard().cachedSwimIds, ['w1']);
});
