import { TIMEZONE, localDate } from './health-model.js';

const DAY = 86400000;
export const DEFAULT_HISTORY_DAYS = 90;
export const MAX_HISTORY_DAYS = 365;
const queries = [
  { type: 'steps', operation: 'daily-rollup', maxDays: 90 },
  { type: 'sleep', operation: 'list', maxDays: 90 },
  { type: 'heart-rate', operation: 'daily-rollup', maxDays: 14 },
  { type: 'daily-resting-heart-rate', operation: 'list', maxDays: 90 },
  { type: 'daily-heart-rate-variability', operation: 'list', maxDays: 90 },
  { type: 'daily-sleep-temperature-derivations', operation: 'list', maxDays: 90 },
  { type: 'daily-respiratory-rate', operation: 'list', maxDays: 90 },
  { type: 'daily-oxygen-saturation', operation: 'list', maxDays: 90 },
  { type: 'active-zone-minutes', operation: 'daily-rollup', maxDays: 90 },
  { type: 'active-minutes', operation: 'daily-rollup', maxDays: 14 },
  { type: 'time-in-heart-rate-zone', operation: 'daily-rollup', maxDays: 90 },
  { type: 'daily-heart-rate-zones', operation: 'reconcile', maxDays: 90 },
  { type: 'active-energy-burned', operation: 'daily-rollup', maxDays: 90 },
  { type: 'total-calories', operation: 'daily-rollup', maxDays: 14 },
  { type: 'distance', operation: 'daily-rollup', maxDays: 90 },
  { type: 'weight', operation: 'list', maxDays: 90 },
  { type: 'height', operation: 'list', maxDays: 90 },
  // Large exercise ranges can return server errors; shorter windows also keep
  // individual pagination chains small while covering the requested range.
  { type: 'exercise', operation: 'list', maxDays: 7 },
];
const shift = (date, days) => new Date(Date.parse(date + 'T00:00:00Z') + days * DAY).toISOString().slice(0, 10);
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && shift(value, 0) === value;

// Only closed Singapore days from completed requests can be reused. An empty page is still coverage.
export function snapshotCoverage(manifest) {
  const start = Date.parse(manifest.started_at ?? manifest.fetched_at);
  if (!Number.isFinite(start) || manifest.timezone !== TIMEZONE) return [];
  let lastClosed = shift(localDate(start), -1);
  if (manifest.current_day_may_be_incomplete && validDate(manifest.to_inclusive) && lastClosed >= manifest.to_inclusive)
    lastClosed = shift(manifest.to_inclusive, -1);
  const days = [];
  for (const result of manifest.results) {
    if (result.has_more !== false || !queries.some(q => q.type === result.type)) continue;
    const ranges = result.requests === undefined ? [{ from: result.from ?? manifest.from, to_inclusive: result.to_inclusive ?? manifest.to_inclusive }] : result.requests;
    if (!Array.isArray(ranges)) continue;
    for (const range of ranges) {
      const from = range?.from, end = range?.to_inclusive;
      if (!validDate(from) || !validDate(end) || (Date.parse(end) - Date.parse(from)) / DAY >= MAX_HISTORY_DAYS) continue;
      for (let date = from; date <= end && date <= lastClosed; date = shift(date, 1)) days.push([result.type, date]);
    }
  }
  return days;
}

export function planHistory({ from, to = localDate(), lookback = DEFAULT_HISTORY_DAYS, covered = [] } = {}) {
  if (!Number.isInteger(lookback) || lookback < 1 || lookback > MAX_HISTORY_DAYS) throw new Error(`Choose one to ${MAX_HISTORY_DAYS} days.`);
  from ??= shift(to, 1 - lookback);
  for (const value of [from, to]) {
    if (!validDate(value)) throw new Error('Choose valid dates in YYYY-MM-DD format.');
  }
  const days = (Date.parse(to) - Date.parse(from)) / DAY + 1;
  if (days < 1 || days > MAX_HISTORY_DAYS) throw new Error(`Choose an inclusive range of one to ${MAX_HISTORY_DAYS} days.`);
  const known = new Set(covered.map(([type, date]) => type + '/' + date));
  const today = localDate();
  return { from, to, days, queries: queries.map(query => {
    const ranges = [];
    let length = 0;
    for (let date = from; date <= to; date = shift(date, 1)) {
      if (date < today && known.has(query.type + '/' + date)) { length = 0; continue; }
      if (!length || length === query.maxDays) {
        ranges.push({ from: date, to: date });
        length = 0;
      } else ranges.at(-1).to = date;
      length++;
    }
    return { ...query, ranges };
  }) };
}

async function reconciledExercises(request, range, index) {
  const response = await request({ type: 'exercise', operation: 'reconcile', ...range }, `.parts/exercise-${index}-reconciled.json`);
  if (!response || response.nextPageToken || response.dataPoints != null && !Array.isArray(response.dataPoints)) throw new Error('Reconciled exercise pagination did not finish.');
  const ids = [...new Set((response.dataPoints ?? []).map(point => {
    const id = (point.dataPointName ?? point.name ?? '').match(/\/dataTypes\/exercise\/dataPoints\/(\d+)$/)?.[1];
    if (!id) throw new Error('Google returned an exercise without a readable record identifier.');
    return id;
  }))];
  const points = [];
  for (const [recordIndex, id] of ids.entries()) {
    const document = await request({ type: 'exercise', operation: 'get', id }, `.parts/exercise-${index}-record-${recordIndex}.json`);
    const point = document.dataPoints?.[0] ?? document;
    if (!point.exercise || point.name?.split('/').at(-1) !== id) throw new Error('Google did not return the requested exercise record.');
    points.push(point);
  }
  return points;
}

export async function collectHistory(plan, request, save, { onProgress = () => {}, readCoverage } = {}) {
  const startedAt = new Date().toISOString();
  const identity = await request({ operation: 'identity' }, 'identity.json');
  if (readCoverage && typeof identity?.healthUserId === 'string' && identity.healthUserId) {
    const covered = await readCoverage(identity.healthUserId, plan.from, plan.to);
    plan = planHistory({ from: plan.from, to: plan.to, covered });
  }
  const results = [];
  for (const query of plan.queries) {
    if (!query.ranges.length) continue;
    const field = query.operation === 'daily-rollup' ? 'rollupDataPoints' : 'dataPoints';
    const points = [], requests = [];
    for (const [index, range] of query.ranges.entries()) {
      const seenTokens = new Set();
      let token = '', batches = 0, operation = query.operation, rangePoints = [];
      try { do {
        if (batches >= 1000) throw new Error('Health pagination did not finish; the snapshot was not marked complete.');
        onProgress({ type: query.type, ...range, batch: batches + 1 });
        const response = await request({ type: query.type, operation: query.operation, ...range, token }, `.parts/${query.type}-${index}-${batches}.json`);
        if (!response || typeof response !== 'object' || response.error || response[field] != null && !Array.isArray(response[field])) throw new Error('Google returned an invalid health response.');
        const rows = response[field] ?? [];
        rangePoints.push(...rows); batches++;
        token = response.nextPageToken ?? '';
        if (typeof token !== 'string' || token && seenTokens.has(token)) throw new Error('Health pagination did not finish; the snapshot was not marked complete.');
        if (token) seenTokens.add(token);
      } while (token); }
      catch (error) {
        if (query.type !== 'exercise' || error.status < 500 || error.status > 599 || !error.status) throw error;
        // Some historical sessions fail the list endpoint even for a single
        // day. Resolve Google's authoritative IDs, then get the original records
        // so recording method, device, notes and metrics are all retained.
        rangePoints = await reconciledExercises(request, range, index);
        operation = 'reconcile-and-get'; batches = rangePoints.length + 1;
      }
      points.push(...rangePoints);
      requests.push({ from: range.from, to_inclusive: range.to, operation, batches, rows: rangePoints.length });
    }
    await save(query.type + '.json', { [field]: points });
    results.push({ type: query.type, operation: query.operation, file: query.type + '.json', rows: points.length, has_more: false, from: query.ranges[0].from, to_inclusive: query.ranges.at(-1).to, requests });
  }
  if (!results.length) return null;
  const manifest = { started_at: startedAt, fetched_at: new Date().toISOString(), timezone: TIMEZONE, from: plan.from, to_inclusive: plan.to, current_day_may_be_incomplete: plan.to === localDate(startedAt), missing_days_are_not_zero: true, results };
  await save('manifest.json', manifest);
  return manifest;
}
