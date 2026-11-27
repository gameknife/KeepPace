import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { HealthStore } from './store.mjs';
import { parseTrackCsv } from './routes.mjs';
import { isProcessLaunchError, runPowerShell } from './runtime.mjs';
import { DEFAULT_HISTORY_DAYS, MAX_HISTORY_DAYS, planHistory } from './history-sync.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT ?? 4317);
const dataRoot = process.env.PERSONAL_HEALTH_DATA_ROOT ?? root;
const store = new HealthStore(dataRoot);
store.importExports();
let sync = { running: false, kind: null, error: null, finishedAt: null };
const env = { ...process.env, GHEALTH_CONFIG_DIR: path.join(root, '.private', 'ghealth'), GHEALTH_PROFILE: 'default', PERSONAL_HEALTH_NODE: process.execPath };
for (const key of ['GHEALTH_ACCESS_TOKEN', 'GHEALTH_CREDENTIALS_FILE', 'GHEALTH_BASE_URL', 'GHEALTH_FORMAT']) delete env[key];
const baseScopes = ['activity_and_fitness.readonly', 'health_metrics_and_measurements.readonly', 'sleep.readonly'];
function readScopes(location = false) {
  let existing = [];
  try { existing = JSON.parse(readFileSync(path.join(root, '.private', 'ghealth', 'credentials.json'), 'utf8').replace(/^\uFEFF/, '')).scopes ?? []; } catch {}
  return [...baseScopes, ...(location || existing.some(scope => scope.endsWith('location.readonly')) ? ['location.readonly'] : [])].join(',');
}

function captureTrack(googleId) {
  return new Promise((resolve, reject) => {
    const child = spawn(path.join(root, '.tools', 'ghealth.exe'), ['data', 'exercise', 'export-tcx', '--id', googleId, '--as', 'csv', '--output', '-'], { cwd: root, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '', errorOutput = '', overflow = false, timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, 120000);
    child.stdout.on('data', chunk => { if (output.length + chunk.length > 8 * 1024 * 1024) { overflow = true; child.kill(); } else output += chunk.toString(); });
    child.stderr.on('data', chunk => { errorOutput = (errorOutput + chunk.toString()).slice(-12000); });
    child.on('error', () => { clearTimeout(timer); reject(Object.assign(new Error('暂时无法运行本地轨迹读取工具。'), { status: 503 })); });
    child.on('close', code => {
      clearTimeout(timer);
      if (code === 0) return resolve(output);
      const permission = /403|401|scope|invalid_grant|not authenticated/i.test(errorOutput);
      reject(Object.assign(new Error(overflow ? '这条轨迹的数据量过大，暂时无法预览。' : timedOut ? '轨迹读取超时，请稍后重试。' : permission ? '读取运动 GPS 需要额外的位置只读授权。' : /400|404/i.test(errorOutput) ? 'Google Health 暂未提供这条锻炼的可导出轨迹。' : 'Google Health 的轨迹导出暂时不可用，请稍后重试。'), { status: permission ? 403 : 502, code: permission ? 'GPS_SCOPE_REQUIRED' : 'GPS_EXPORT_FAILED' }));
    });
  });
}
const routeJobs = new Map();
async function loadRoute(id, refresh = false) {
  const workout = store.workout(id);
  if (!workout) throw Object.assign(new Error('没有找到这条锻炼。'), { status: 404 });
  const cached = store.route(id);
  if (!refresh && cached && cached.workoutUpdatedAt === workout.updatedAt) return { ...cached, cached: true };
  if (!workout.googleId) throw Object.assign(new Error('这条锻炼暂时没有可用的轨迹导出标识。'), { status: 404 });
  if (routeJobs.has(id)) return routeJobs.get(id);
  if (routeJobs.size >= 2) throw Object.assign(new Error('正在读取其他轨迹，请稍后重试。'), { status: 429 });
  const promise = (async () => {
    const csv = await captureTrack(workout.googleId);
    const payload = { ...parseTrackCsv(csv), workoutUpdatedAt: workout.updatedAt, fetchedAt: new Date().toISOString() };
    store.saveRoute(id, payload);
    return { ...payload, cached: false };
  })();
  routeJobs.set(id, promise);
  try { return await promise; } finally { routeJobs.delete(id); }
}

function run(command, args, timeout = 180000) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeout);
    child.stdout.on('data', chunk => { output = (output + chunk.toString()).slice(-20000); });
    child.stderr.on('data', chunk => { output = (output + chunk.toString()).slice(-20000); });
    child.on('error', error => { clearTimeout(timer); reject(error); });
    child.on('close', code => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else {
        const auth = /invalid_grant|invalid_token|not authenticated|expired|401|authorization|authenticate/i.test(output);
        reject(new Error(timedOut ? '同步等待超时，请稍后重试。' : auth ? 'Google 授权已失效，请点击「重新连接」。' : /403|permission|scope/i.test(output) ? 'Google 拒绝了访问，请检查测试用户与只读权限后重新连接。' : '本次连接未完成，请检查网络和 Google Health 手机端同步后重试。'));
      }
    });
  });
}

async function beginSync(kind, days) {
  if (sync.running) return;
  sync = { running: true, kind, days, error: null, finishedAt: null };
  try {
    if (kind === 'login' || kind === 'gps-login') {
      await run(path.join(root, '.tools', 'ghealth.exe'), ['auth', 'login', '--scopes', readScopes(kind === 'gps-login')], 300000);
    }
    const { from, to } = planHistory({ lookback: days });
    await runPowerShell((command, args) => run(command, args, 900000), ['-NoProfile', '-File', path.join(root, 'scripts', 'health.ps1'), '-Action', 'Fetch', '-From', from, '-To', to]);
    store.importExports();
  } catch (error) { sync.error = isProcessLaunchError(error) ? '无法启动本地同步工具，请重新打开应用后重试。' : error.message; }
  finally { sync.running = false; sync.finishedAt = new Date().toISOString(); }
}

const assets = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/assistant.js': ['assistant.js', 'text/javascript; charset=utf-8'],
  '/trend-image.js': ['trend-image.js', 'text/javascript; charset=utf-8'],
  '/share-landscape.webp': ['share-landscape.webp', 'image/webp'],
  '/pace.js': ['pace.js', 'text/javascript; charset=utf-8'],
  '/route-geometry.js': ['route-geometry.js', 'text/javascript; charset=utf-8'],
  '/route-map.js': ['route-map.js', 'text/javascript; charset=utf-8'],
  '/vendor/leaflet/leaflet.js': ['vendor/leaflet/leaflet.js', 'text/javascript; charset=utf-8'],
  '/vendor/leaflet/leaflet.js.map': ['vendor/leaflet/leaflet.js.map', 'application/json; charset=utf-8'],
  '/vendor/leaflet/leaflet.css': ['vendor/leaflet/leaflet.css', 'text/css; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/favicon.svg': ['favicon.svg', 'image/svg+xml'],
};
for (const name of ['layers.png', 'layers-2x.png', 'marker-icon.png', 'marker-icon-2x.png', 'marker-shadow.png']) assets['/vendor/leaflet/images/' + name] = ['vendor/leaflet/images/' + name, 'image/png'];
const json = (response, value, status = 200) => { response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); response.end(JSON.stringify(value)); };
async function body(request, fallback) {
  let buffer = '';
  for await (const chunk of request) {
    buffer += chunk;
    if (buffer.length > 16000) throw Object.assign(new Error('请求过大。'), { status: 413 });
  }
  if (!buffer && fallback !== undefined) return fallback;
  try { return JSON.parse(buffer); }
  catch { throw Object.assign(new Error('请求格式不正确。'), { status: 400 }); }
}

const server = http.createServer(async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
  const host = request.headers.host;
  if (![ `127.0.0.1:${port}`, `localhost:${port}` ].includes(host)) return json(response, { error: '仅限本机访问。' }, 403);
  const url = new URL(request.url, `http://${host}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      if (request.headers['sec-fetch-site'] === 'cross-site' || request.headers.origin && request.headers.origin !== `http://${host}`) return json(response, { error: '不允许跨站请求。' }, 403);
      if (request.method !== 'GET' && request.headers['x-local-request'] !== '1') return json(response, { error: '请求来源无效。' }, 403);
      if (request.method === 'GET' && url.pathname === '/api/health') return json(response, { app: 'PersonalHealth', version: '0.1.0' });
      if (request.method === 'GET' && url.pathname === '/api/dashboard') {
        const autoSyncEligible = dataRoot === root && existsSync(path.join(root, '.tools', 'ghealth.exe')) && existsSync(path.join(root, '.private', 'ghealth', 'credentials.json'));
        return json(response, { ...store.dashboard(), autoSyncEligible, sync });
      }
      if (request.method === 'GET' && url.pathname === '/api/sync') return json(response, sync);
      if (request.method === 'POST' && ['/api/sync', '/api/connect', '/api/connect-gps'].includes(url.pathname)) {
        const options = await body(request, {});
        const days = options?.days ?? DEFAULT_HISTORY_DAYS;
        if (!Number.isInteger(days) || days < 1 || days > MAX_HISTORY_DAYS) return json(response, { error: `同步范围须为 1–${MAX_HISTORY_DAYS} 天。` }, 400);
        if (sync.running) return json(response, { error: '已有同步或连接正在进行。' }, 409);
        if (!existsSync(path.join(root, '.tools', 'ghealth.exe'))) return json(response, { error: '没有找到本地同步工具。' }, 503);
        void beginSync(url.pathname === '/api/connect-gps' ? 'gps-login' : url.pathname === '/api/connect' ? 'login' : 'fetch', days);
        return json(response, sync, 202);
      }
      const routeMatch = /^\/api\/workouts\/([a-f0-9]{24})\/route$/.exec(url.pathname);
      if (request.method === 'POST' && routeMatch) {
        const options = await body(request);
        return json(response, await loadRoute(routeMatch[1], options.refresh === true));
      }
      if (request.method === 'PUT' && url.pathname === '/api/preferences') return json(response, store.savePreferences(await body(request)));
      if (request.method === 'PUT' && url.pathname === '/api/note') return json(response, store.saveNote(await body(request)));
      return json(response, { error: '没有这个接口。' }, 404);
    }
    const asset = assets[url.pathname];
    if (!asset || !['GET', 'HEAD'].includes(request.method)) { response.writeHead(404); return response.end('Not found'); }
    response.writeHead(200, { 'Content-Type': asset[1] });
    response.end(request.method === 'HEAD' ? undefined : readFileSync(path.join(root, 'public', asset[0])));
  } catch (error) { json(response, { error: error.status ? error.message : '暂时无法读取本地数据，请稍后重试。', ...(error.code?.startsWith('GPS_') ? { code: error.code } : {}) }, error.status ?? 500); }
});
server.listen(port, '127.0.0.1', () => console.log(`PersonalHealth Local: http://127.0.0.1:${port}`));
server.on('error', error => { console.error(error.code === 'EADDRINUSE' ? `端口 ${port} 已占用。` : error.message); process.exitCode = 1; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => { store.close(); process.exit(0); }));
