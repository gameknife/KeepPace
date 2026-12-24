import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fetchHistory, planHistory } from '../legacy/server/history-sync.mjs';
import { snapshotCoverage } from '../src/domain/history.js';
import { localDate } from '../src/domain/health-model.js';
import { HealthStore } from '../legacy/server/store.mjs';

const range = { from: '2026-08-10', to: '2026-11-07' };
const argument = (args, key) => args[args.indexOf(key) + 1];
const dateParts = date => { const [year, month, day] = date.split('-').map(Number); return { year, month, day }; };
function dates(from, to) {
  const result = [];
  for (let date = Date.parse(from); date <= Date.parse(to); date += 86400000) result.push(new Date(date).toISOString().slice(0, 10));
  return result;
}
async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'personal-health-history-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}
const readJSON = async file => JSON.parse(await readFile(file, 'utf8'));
async function noData(args) {
  if (!args.includes('--output')) return;
  const data = args[0] === 'data' ? { [args[2] === 'daily-rollup' ? 'rollupDataPoints' : 'dataPoints']: [] } : {};
  await writeFile(argument(args, '--output'), JSON.stringify(data));
}

test('90-day plans cover every day once and respect heart-rate aggregation limits', () => {
  const plan = planHistory({ to: range.to });
  assert.equal(plan.from, range.from); assert.equal(plan.days, 90);
  for (const query of plan.queries) {
    assert.deepEqual(query.ranges.flatMap(part => dates(part.from, part.to)), dates(range.from, range.to));
    for (const part of query.ranges) assert.ok(dates(part.from, part.to).length <= query.maxDays);
  }
  assert.equal(plan.queries.find(query => query.type === 'heart-rate').ranges.length, 7);
  assert.equal(plan.queries.find(query => query.type === 'exercise').ranges.length, 13);
  assert.equal(planHistory({ from: '2024-02-28', to: '2024-03-01' }).days, 3);
  for (const invalid of [{ from: '2025-11-07', to: range.to }, { from: range.to, to: range.from }, { from: '2026-02-30', to: '2026-03-01' }, { to: range.to, lookback: 366 }]) assert.throws(() => planHistory(invalid));
  const longer = planHistory({ to: '2026-11-25', lookback: 180 });
  assert.equal(longer.from, '2026-05-30');
  for (const query of longer.queries) {
    assert.deepEqual(query.ranges.flatMap(part => dates(part.from, part.to)), dates(longer.from, longer.to));
    assert.ok(query.ranges.every(part => dates(part.from, part.to).length <= query.maxDays));
  }
});

test('all date windows and list continuation batches merge without losing original timestamps or records', async t => {
  const root = await fixture(t), calls = [];
  const physicalTime = '2026-11-04T08:00:00+08:00';
  const runCli = async args => {
    calls.push(args);
    if (args[0] !== 'data') return noData(args);
    const type = args[1], field = args[2] === 'daily-rollup' ? 'rollupDataPoints' : 'dataPoints';
    let response = { [field]: [] };
    if (type === 'steps' || type === 'heart-rate') response[field] = dates(argument(args, '--from'), argument(args, '--to')).map(date => ({ civilStartTime: { date: dateParts(date) }, ...(type === 'steps' ? { steps: { countSum: '1000' } } : { heartRate: { beatsPerMinuteAvg: 80 } }) }));
    if (type === 'sleep') {
      const next = args.includes('--page-token');
      response.dataPoints = [{ name: next ? 'sleep-b' : 'sleep-a', sleep: { interval: { startTime: '2026-11-03T16:00:00Z', endTime: '2026-11-03T23:00:00Z' }, metadata: { mainSleep: true }, summary: { minutesAsleep: '390' } } }];
      if (!next) response.nextPageToken = 'more-sleep';
      else assert.equal(argument(args, '--page-token'), 'more-sleep');
    }
    if (type === 'weight') response.dataPoints = [{ name: 'weight-manual', dataSource: { recordingMethod: 'MANUAL' }, weight: { sampleTime: { physicalTime }, weightGrams: 69200, notes: '晨起' } }];
    await writeFile(argument(args, '--output'), JSON.stringify(response));
  };
  const { directory, manifest } = await fetchHistory(root, { ...range, runCli });
  assert.equal(manifest.results.length, 18);
  assert.ok(manifest.results.every(result => !result.has_more && result.from === range.from && result.to_inclusive === range.to));
  assert.equal(manifest.results.find(result => result.type === 'heart-rate').rows, 90);
  assert.equal(manifest.results.find(result => result.type === 'sleep').requests[0].batches, 2);
  assert.equal((await readJSON(path.join(directory, 'sleep.json'))).dataPoints.length, 2);
  assert.equal((await readJSON(path.join(directory, 'weight.json'))).dataPoints[0].weight.sampleTime.physicalTime, physicalTime);
  assert.equal(calls.filter(args => args[1] === 'heart-rate').length, 7);
  const store = new HealthStore(root, ':memory:');
  try {
    assert.equal(store.importExports().imported, 1);
    assert.equal(store.importExports().imported, 0);
    const data = store.dashboard();
    assert.equal(data.days.length, 90); assert.equal(data.days[0].date, range.from); assert.equal(data.days.at(-1).date, range.to);
    assert.equal(data.weights[0].kg, 69.2); assert.equal(data.weights[0].source.label, '手动录入');
  } finally { store.close(); }
});

test('a failed historical request never publishes a partial snapshot', async t => {
  const root = await fixture(t);
  await assert.rejects(fetchHistory(root, { ...range, runCli: async args => {
    if (args[1] === 'heart-rate') throw new Error('Network interrupted');
    await noData(args);
  } }), /Network interrupted/);
  const folders = await readdir(path.join(root, 'data'));
  assert.equal(folders.length, 1);
  assert.ok(!(await readdir(path.join(root, 'data', folders[0]))).includes('manifest.json'));
});

test('exercise server errors fall back to authoritative IDs and original records with source and notes intact', async t => {
  const root = await fixture(t), calls = [];
  const record = { name: 'users/me/dataTypes/exercise/dataPoints/123', dataSource: { recordingMethod: 'MANUAL', device: { displayName: 'Fitbit Air' } }, exercise: { exerciseType: 'WALKING', interval: { startTime: '2026-09-10T04:00:00Z', endTime: '2026-09-10T04:30:00Z' }, activeDuration: '1800s', notes: '午间步行', metricsSummary: { distanceMillimeters: 2500000 } } };
  const { directory, manifest } = await fetchHistory(root, { from: '2026-09-10', to: '2026-09-10', runCli: async args => {
    calls.push(args);
    if (args[1] !== 'exercise') return noData(args);
    if (args[2] === 'list') throw Object.assign(new Error('Internal error'), { status: 500 });
    const response = args[2] === 'reconcile' ? { dataPoints: [{ dataPointName: record.name, exercise: record.exercise }] } : { dataPoints: [record] };
    if (args[2] === 'get') assert.equal(argument(args, '--id'), '123');
    await writeFile(argument(args, '--output'), JSON.stringify(response));
  } });
  assert.deepEqual((await readJSON(path.join(directory, 'exercise.json'))).dataPoints, [record]);
  assert.equal(manifest.results.find(result => result.type === 'exercise').requests[0].operation, 'reconcile-and-get');
  assert.deepEqual(calls.filter(args => args[1] === 'exercise').map(args => args[2]), ['list', 'reconcile', 'get']);
  const store = new HealthStore(root, ':memory:');
  try {
    store.importExports();
    assert.equal(store.dashboard().workouts[0].source.label, '手动录入');
    assert.equal(store.dashboard().workouts[0].notes, '午间步行');
  } finally { store.close(); }
});

test('exercise permission errors do not use another endpoint as a fallback', async t => {
  const root = await fixture(t);
  let reconciled = false;
  await assert.rejects(fetchHistory(root, { ...range, runCli: async args => {
    if (args[1] === 'exercise') {
      if (args[2] === 'reconcile') reconciled = true;
      throw Object.assign(new Error('permission denied'), { status: 403 });
    }
    await noData(args);
  } }), /permission denied/);
  assert.equal(reconciled, false);
});

test('a repeated continuation token or incomplete rollup cannot be treated as complete', async t => {
  const root = await fixture(t);
  for (const type of ['sleep', 'heart-rate']) {
    await assert.rejects(fetchHistory(root, { ...range, runCli: async args => {
      if (args[1] === type) await writeFile(argument(args, '--output'), JSON.stringify({ [args[2] === 'list' ? 'dataPoints' : 'rollupDataPoints']: [], nextPageToken: 'stuck-token' }));
      else await noData(args);
    } }), /pagination did not finish/);
  }
  for (const folder of await readdir(path.join(root, 'data'))) assert.ok(!(await readdir(path.join(root, 'data', folder))).includes('manifest.json'));
});

test('coverage uses complete per-type ranges and leaves the day that was still open at sync start', () => {
  const manifest = { timezone: 'Asia/Singapore', from: '2026-11-01', to_inclusive: '2026-11-05',
    started_at: '2026-11-04T15:59:00Z', fetched_at: '2026-11-04T16:01:00Z',
    results: [
      { type: 'steps', has_more: false, requests: [
        { from: '2026-11-01', to_inclusive: '2026-11-01' }, { from: '2026-11-03', to_inclusive: '2026-11-05' }] },
      { type: 'exercise', has_more: false, from: '2026-11-02', to_inclusive: '2026-11-04', rows: 0 },
      { type: 'sleep', has_more: true }, { type: 'weight', has_more: false, requests: [] },
    ] };
  assert.deepEqual(snapshotCoverage(manifest), [
    ['steps', '2026-11-01'], ['steps', '2026-11-03'], ['exercise', '2026-11-02'], ['exercise', '2026-11-03'],
  ]);
  const plan = planHistory({ from: manifest.from, to: manifest.to_inclusive, covered: snapshotCoverage(manifest) });
  assert.deepEqual(plan.queries.find(q => q.type === 'steps').ranges, [
    { from: '2026-11-02', to: '2026-11-02' }, { from: '2026-11-04', to: '2026-11-05' },
  ]);
  assert.deepEqual(snapshotCoverage({ ...manifest, timezone: 'UTC' }), []);
});

test('a second sync requests only today, backfills an expanded window and keeps coverage per account', async t => {
  const root = await fixture(t);
  const to = localDate(), calls = [];
  let account = 'fixture-account';
  const runCli = async args => {
    if (args[0] === 'user') return writeFile(argument(args, '--output'), JSON.stringify({ healthUserId: account }));
    if (args[0] === 'data') calls.push([args[1], argument(args, '--from'), argument(args, '--to')]);
    return noData(args);
  };
  const first = planHistory({ to, lookback: 90 });
  const sync = (from, end = to) => fetchHistory(root, { from, to: end, runCli });
  await sync(first.from);
  assert.equal(calls.length, 48);
  calls.length = 0;
  const second = await sync(first.from);
  assert.equal(calls.length, 18);
  assert.ok(calls.every(([, start, end]) => start === to && end === to));
  assert.ok(second.manifest.results.every(result => result.requests.length === 1 && result.from === to));
  calls.length = 0;
  const extended = await sync(planHistory({ to, lookback: 92 }).from);
  for (const result of extended.manifest.results) {
    assert.deepEqual(result.requests.map(r => [r.from, r.to_inclusive]), [
      [extended.manifest.from, planHistory({ to, lookback: 91 }).from], [to, to],
    ]);
  }
  const before = await readdir(path.join(root, 'data'));
  calls.length = 0;
  assert.equal((await sync(first.from, first.from)).manifest, null);
  assert.deepEqual(calls, []);
  assert.deepEqual(await readdir(path.join(root, 'data')), before);
  account = 'another-fixture-account';
  await sync(first.from, first.from);
  assert.equal(calls.length, 18);
});

test('legacy snapshots seed coverage on upgrade and a failed backfill remains eligible for retry', async t => {
  const root = await fixture(t), from = '2026-11-03', to = '2026-11-05';
  const output = await fetchHistory(root, { from, to, runCli: noData });
  await writeFile(path.join(output.directory, 'identity.json'), JSON.stringify({ healthUserId: 'legacy' }));
  // Existing snapshots can have only a manifest-level range and no query batches.
  await writeFile(path.join(output.directory, 'manifest.json'), JSON.stringify({ from, to_inclusive: to,
    timezone: 'Asia/Singapore', fetched_at: to + 'T04:00:00Z', current_day_may_be_incomplete: true,
    results: [{ type: 'sleep', rows: 0, has_more: false }] }));
  const oldStore = new HealthStore(root);
  oldStore.db.prepare('INSERT INTO snapshots VALUES (?, ?, 0, 4)').run(path.basename(output.directory), to + 'T04:00:00Z');
  oldStore.close();
  let fail = true;
  const calls = [];
  const runCli = async args => {
    if (args[0] === 'user') return writeFile(argument(args, '--output'), JSON.stringify({ healthUserId: 'legacy' }));
    if (args[0] === 'data') {
      calls.push([args[1], argument(args, '--from'), argument(args, '--to')]);
      if (fail && args[1] === 'heart-rate') throw new Error('interrupted');
    }
    return noData(args);
  };
  await assert.rejects(fetchHistory(root, { from, to, runCli }), /interrupted/);
  fail = false;
  calls.length = 0;
  await fetchHistory(root, { from, to, runCli });
  assert.deepEqual(calls.find(([type]) => type === 'sleep'), ['sleep', to, to]);
  assert.deepEqual(calls.find(([type]) => type === 'steps'), ['steps', from, to]);
  assert.equal((await fetchHistory(root, { from, to, runCli })).manifest, null);
});
