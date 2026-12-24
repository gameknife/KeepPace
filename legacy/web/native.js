import { addSleepTotals, DEFAULT_PREFERENCES, localDate, normalize, normalizeIntraday, normalizeSwimLengths, TIMEZONE, validateNote, validatePreferences } from './health-model.js';
import { collectHistory, planHistory, snapshotCoverage } from './history.js';
import { routeFromRows } from './track.js';

async function invoke(command, args) {
  try { return await window.__TAURI__.core.invoke(command, args); }
  catch (e) { throw Object.assign(new Error(e?.message ?? String(e)), { status: e?.status }); }
}
const storage = (action, data = {}) => invoke('storage', { action, data });
const google = (resource, query = [], body = null) => invoke('google_read', { resource, query, body });

function dataRequest({ type, operation, from, to, token, id }) {
  if (operation === 'identity') return google('identity');
  const resource = `dataTypes/${type}/dataPoints`;
  if (operation === 'get') return google(`${resource}/${id}`);
  const end = new Date(Date.parse(to) + 86400000).toISOString().slice(0, 10);
  if (operation === 'daily-rollup') {
    const civil = date => {
      const [year, month, day] = date.split('-').map(Number);
      return { date: { year, month, day } };
    };
    return google(resource + ':dailyRollUp', [], {
      range: { start: civil(from), end: civil(end) }, windowSizeDays: 1, ...(token && { pageToken: token }),
    });
  }
  if (operation === 'rollup') {
    const startTime = new Date(from + 'T00:00:00+08:00').toISOString();
    const endTime = new Date(end + 'T00:00:00+08:00').toISOString();
    return google(resource + ':rollUp', [], {
      range: { startTime, endTime }, windowSize: '3600s', ...(token && { pageToken: token }),
    });
  }
  const field = ({
    sleep: 'sleep.interval.civil_end_time',
    exercise: 'exercise.interval.civil_start_time',
    sedentary_period: 'sedentary_period.interval.civil_start_time',
    swim_lengths_data: 'swim_lengths_data.interval.civil_start_time',
    weight: 'weight.sample_time.physical_time',
    height: 'height.sample_time.physical_time',
  })[type.replaceAll('-', '_')] ?? type.replaceAll('-', '_') + '.date';
  const bound = date => ['weight', 'height'].includes(type) ? new Date(date + 'T00:00:00+08:00').toISOString()
    : ['sleep', 'exercise', 'sedentary-period', 'swim-lengths-data'].includes(type) ? date + 'T00:00:00' : date;
  const query = [['filter', `${field} >= "${bound(from)}" AND ${field} < "${bound(end)}"`]];
  if (operation === 'reconcile') {
    if (token) query.push(['pageToken', token]);
    return google(resource + ':reconcile', query);
  }
  query.push(['pageSize', type === 'exercise' || type === 'sleep' ? '25' : '500']);
  if (token) query.push(['pageToken', token]);
  return google(resource, query);
}

async function importSnapshot(id, skipInvalid = false) {
  let snapshot;
  try {
    const { manifest, docs, account } = await storage('snapshot', { id });
    snapshot = normalize(manifest, type => docs[type]);
    if (account) Object.assign(snapshot, { account, covered: snapshotCoverage(manifest) });
  } catch (error) {
    if (skipInvalid) return;
    throw error;
  }
  await storage('import', { id, ...snapshot });
}

let sync = { running: false, kind: null, error: null, finishedAt: null };
async function synchronize(kind, days) {
  try {
    if (kind !== 'fetch') await invoke('connect', { gps: kind === 'gps-login' });
    const plan = planHistory({ lookback: days });
    sync.kind = 'fetch';
    const id = await storage('begin');
    const save = (file, value) => storage('write', { id, file, value });
    const manifest = await collectHistory(plan, async (query, file) => {
      const value = JSON.parse(await dataRequest(query));
      await save(file, value);
      return value;
    }, save, { readCoverage: (account, from, to) => storage('coverage', { account, from, to }) });
    if (manifest) await importSnapshot(id);
  } catch (error) { sync.error = error.message; }
  finally { sync.running = false; sync.finishedAt = new Date().toISOString(); }
}

function parseTcx(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.documentElement.localName !== 'TrainingCenterDatabase' || doc.getElementsByTagName('parsererror').length)
    throw new Error('Google 返回的轨迹格式无效。');
  const rows = [];
  for (const [group, track] of [...doc.getElementsByTagNameNS('*', 'Track')].entries()) {
    for (const point of track.getElementsByTagNameNS('*', 'Trackpoint')) {
      const field = name => point.getElementsByTagNameNS('*', name)[0]?.textContent?.trim();
      rows.push({ group, time: field('Time'), latitude_deg: field('LatitudeDegrees'),
        longitude_deg: field('LongitudeDegrees'), altitude_m: field('AltitudeMeters'),
        distance_m: field('DistanceMeters'), heart_rate_bpm: field('HeartRateBpm'), speed_mps: field('Speed') });
    }
  }
  return routeFromRows(rows);
}

const routeJobs = new Map();
async function loadRoute(id, refresh) {
  const { googleId, updatedAt, cached } = await storage('route', { id });
  if (!refresh && cached && updatedAt === cached.workoutUpdatedAt) return { ...cached, cached: true };
  if (!googleId) throw new Error('这条锻炼暂时没有可用的轨迹导出标识。');
  try {
    const text = await google(`dataTypes/exercise/dataPoints/${googleId}:exportExerciseTcx`, [['alt', 'media']]);
    const route = { ...parseTcx(text), workoutUpdatedAt: updatedAt, fetchedAt: new Date().toISOString() };
    await storage('saveRoute', { id, route });
    return { ...route, cached: false };
  } catch (e) {
    if ([401, 403].includes(e.status) || /授权已失效|先连接 Google/.test(e.message)) {
      throw Object.assign(new Error('读取运动 GPS 需要额外的位置只读授权。'), { code: 'GPS_SCOPE_REQUIRED' });
    }
    throw e;
  }
}

async function collectAllPages(type, operation, from, to) {
  const field = operation === 'rollup' ? 'rollupDataPoints' : 'dataPoints';
  const points = [];
  let token = '';
  for (let i = 0; i < 20; i++) {
    const doc = JSON.parse(await dataRequest({ type, operation, from, to, token }));
    points.push(...(doc[field] ?? []));
    token = doc.nextPageToken ?? '';
    if (!token) break;
  }
  return { [field]: points };
}

const intradayJobs = new Map();
async function loadIntraday(date, refresh) {
  const cached = await storage('intraday', { date });
  if (!refresh && cached && date < localDate()) return { ...cached, cached: true };
  const [stepsDoc, hrDoc, sedentaryDoc] = await Promise.all([
    collectAllPages('steps', 'rollup', date, date),
    collectAllPages('heart-rate', 'rollup', date, date),
    collectAllPages('sedentary-period', 'list', date, date),
  ]);
  const intraday = normalizeIntraday(date, stepsDoc, hrDoc, sedentaryDoc);
  await storage('saveIntraday', { date, intraday });
  return { ...intraday, cached: false };
}

const swimJobs = new Map();
async function loadSwim(id, refresh) {
  const { workout, cached } = await storage('swim', { id });
  if (!refresh && cached && workout.updatedAt === cached.workoutUpdatedAt) return { ...cached, cached: true };
  const from = workout.date;
  const to = localDate(workout.end);
  const swimDoc = await collectAllPages('swim-lengths-data', 'list', from, to);
  const swim = normalizeSwimLengths(workout, swimDoc);
  await storage('saveSwim', { id, swim });
  return { ...swim, cached: false };
}

export async function nativeApi(url, options) {
  const data = options.body ? JSON.parse(options.body) : {};
  if (url === '/api/dashboard') {
    for (const id of await storage('pending')) await importSnapshot(id, true);
    const dashboard = await storage('dashboard');
    addSleepTotals(dashboard.days, dashboard.sleep);
    return { ...dashboard, timezone: TIMEZONE, today: localDate(), autoSyncEligible: dashboard.connected === true, preferences: { ...DEFAULT_PREFERENCES, ...dashboard.preferences }, sync };
  }
  if (url === '/api/preferences') return storage('preferences', validatePreferences(data));
  if (url === '/api/note') return storage('note', validateNote(data));
  if (url === '/api/sync' && !options.method) return sync;
  if (['/api/sync', '/api/connect', '/api/connect-gps'].includes(url)) {
    if (sync.running) throw new Error('已有同步或连接正在进行。');
    const kind = url === '/api/connect-gps' ? 'gps-login' : url === '/api/connect' ? 'login' : 'fetch';
    sync = { running: true, kind, days: data.days, error: null, finishedAt: null };
    void synchronize(kind, data.days);
    return sync;
  }
  const intradayDate = url.match(/^\/api\/intraday\/(\d{4}-\d{2}-\d{2})$/)?.[1];
  if (intradayDate) {
    if (intradayJobs.has(intradayDate)) return intradayJobs.get(intradayDate);
    const job = loadIntraday(intradayDate, data.refresh === true).finally(() => intradayJobs.delete(intradayDate));
    intradayJobs.set(intradayDate, job);
    return job;
  }
  const swimId = url.match(/^\/api\/workouts\/([a-f0-9]{24})\/swim$/)?.[1];
  if (swimId) {
    if (swimJobs.has(swimId)) return swimJobs.get(swimId);
    const job = loadSwim(swimId, data.refresh === true).finally(() => swimJobs.delete(swimId));
    swimJobs.set(swimId, job);
    return job;
  }
  const id = url.match(/^\/api\/workouts\/([a-f0-9]{24})\/route$/)?.[1];
  if (!id) throw new Error('没有这个接口。');
  if (routeJobs.has(id)) return routeJobs.get(id);
  if (routeJobs.size >= 2) throw new Error('正在读取其他轨迹，请稍后重试。');
  const job = loadRoute(id, data.refresh).finally(() => routeJobs.delete(id));
  routeJobs.set(id, job);
  return job;
}
