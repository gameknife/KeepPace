import { routeGeometry } from './route-geometry.js';
import { formatPace } from './pace.js';
import { isWalkingType, workoutDisplay } from './assistant.js';

const dayMs = 86400000;
const number = (value, digits = 2) => value.toLocaleString('zh-CN', { maximumFractionDigits: digits });

// Match measurements by instant even if older exports used different UTC offsets.
export function dailyWeights(records) {
  const latest = new Map();
  for (const record of records) {
    const previous = latest.get(record.date);
    if (Number.isFinite(record.kg) && (!previous || Date.parse(record.at) >= Date.parse(previous.at))) latest.set(record.date, record);
  }
  return new Map(Array.from(latest, ([date, record]) => [date, record.kg]));
}

export function shareReadings(data, metric, from, to) {
  let values;
  if (metric === 'weight') values = dailyWeights(data.weights);
  else if (metric === 'walking') {
    values = new Map();
    for (const record of data.workouts) {
      if (isWalkingType(record.type) && Number.isFinite(record.distanceKm))
        values.set(record.date, (values.get(record.date) ?? 0) + record.distanceKm);
    }
  } else values = new Map(data.days.map(day => [day.date, day[metric]]));
  return Array.from(values, ([date, value]) => ({ date, value }))
    .filter(point => point.date >= from && point.date <= to && Number.isFinite(point.value))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function cubicSpans(points, flatStart = false, flatEnd = false) {
  // Limit tangents to the adjacent slopes so interpolation cannot overshoot a measurement.
  const slopes = points.slice(1).map(([x, y], index) => (y - points[index][1]) / (x - points[index][0]));
  const tangents = points.map((_, index) => {
    if (index === 0) return flatStart ? 0 : slopes[0];
    if (index === points.length - 1) return flatEnd ? 0 : slopes.at(-1);
    const before = slopes[index - 1], after = slopes[index];
    return Math.sign(before) === Math.sign(after) ? Math.sign(before) * Math.min(Math.abs(before), Math.abs(after)) : 0;
  });
  return points.slice(1).map(([x2, y2], i) => {
    const [x1, y1] = points[i];
    const third = (x2 - x1) / 3;
    return [x1 + third, y1 + third * tangents[i], x2 - third, y2 - third * tangents[i + 1], x2, y2];
  });
}

export function trendPath(points, smooth) {
  const commands = smooth ? cubicSpans(points).map(span => 'C' + span.join(','))
    : points.slice(1).map(point => 'L' + point.join(','));
  return ['M' + points[0].join(','), ...commands].join(' ');
}

const monthDay = date => Number(date.slice(5, 7)) + '月' + Number(date.slice(8)) + '日';
const colors = { green: '#33745f', purple: '#776389', orange: '#a35e43', blue: '#456e87' };

export function posterStory(readings, metric, info, goal) {
  const first = readings[0], last = readings.at(-1);
  const peak = readings.reduce((best, p) => p.value > best.value ? p : best);
  const low = readings.reduce((best, p) => p.value < best.value ? p : best);
  const sum = readings.reduce((total, p) => total + p.value, 0);
  const average = sum / readings.length;
  const reached = readings.filter(p => p.value >= goal).length;
  const peakDay = monthDay(peak.date);
  if (metric === 'steps' || metric === 'walking') {
    const story = metric === 'steps' && reached
      ? '有 ' + reached + ' 天，走到了 ' + number(goal) + ' 步。'
      : readings.length === 1 ? peakDay + '，记下了这一天的脚步。'
      : peakDay + '走得最远，一共 ' + number(peak.value) + ' ' + info.unit + '。';
    const note = metric === 'steps'
      ? '日均 ' + number(Math.round(average)) + ' 步'
      : '单日最远 ' + number(peak.value) + ' km';
    return { lead: '这段时间，一共走了', value: sum, unit: info.unit, story, note, label: '累计' + info.name };
  }
  if (metric === 'weight') {
    const delta = last.value - first.value;
    const story = readings.length === 1 ? monthDay(last.date) + '，记下了这一刻的体重。'
      : Math.abs(delta) < 0.05 ? '这段时间，体重稳稳保持在 ' + number(last.value, 1) + ' kg。'
      : '从 ' + number(first.value, 1) + ' 到 ' + number(last.value, 1) + ' kg，' + (delta < 0 ? '轻了 ' : '重了 ') + number(Math.abs(delta), 1) + ' kg。';
    const note = readings.length > 1 ? number(low.value, 1) + ' – ' + number(peak.value, 1) + ' kg' : monthDay(last.date);
    return { lead: '最近一次称重', value: last.value, unit: 'kg', story, note, label: '最近一次测量' };
  }
  if (metric === 'sleep') {
    const minutes = Math.round(peak.value);
    return {
      lead: '这段时间，平均每晚睡了', value: average / 60, unit: '小时', label: '平均主睡眠',
      note: '最长 ' + Math.floor(minutes / 60) + 'h' + String(minutes % 60).padStart(2, '0') + 'm',
      story: peakDay + '睡得最久，有 ' + Math.floor(minutes / 60) + ' 小时 ' + minutes % 60 + ' 分钟。',
    };
  }
  const range = low.value === peak.value ? number(low.value) : number(low.value) + ' – ' + number(peak.value);
  return {
    lead: '这段时间的平均' + info.name, value: average, unit: info.unit, label: '平均' + info.name,
    note: range + ' ' + info.unit,
    story: '这 ' + readings.length + ' 天里，' + info.name + '落在 ' + range + ' ' + info.unit + '。',
  };
}

export function posterTrend(readings, from) {
  const start = Date.parse(from);
  const runs = [];
  for (const { date, value } of readings) {
    const day = (Date.parse(date) - start) / dayMs;
    if (!runs.length || day !== runs.at(-1).at(-1).day + 1) runs.push([]);
    runs.at(-1).push({ day, value });
  }
  const points = [];
  // At poster width, about 100 points leave enough space to see individual turns.
  const stride = Math.max(1, Math.ceil(readings.length / 100));
  for (const run of runs) {
    points.push({ ...run[0], gapBefore: points.length > 0 });
    for (let i = 1; i < run.length - 1; i += stride) {
      if (stride === 1) {
        const value = (run[i - 1].value + 6 * run[i].value + run[i + 1].value) / 8;
        points.push({ day: run[i].day, value });
      } else {
        const group = run.slice(i, Math.min(i + stride, run.length - 1));
        const day = (group[0].day + group.at(-1).day) / 2;
        points.push({ day, value: group.reduce((sum, p) => sum + p.value, 0) / group.length });
      }
    }
    if (run.length > 1) points.push(run.at(-1));
  }
  return { points, stride, hasGaps: runs.length > 1 };
}

function drawCaption(ctx, caption, yStart, ink, serif) {
  if (!caption) return;
  ctx.fillStyle = '#ba8954';
  ctx.fillRect(35, yStart, 2, 36);
  const lines = [''];
  for (const char of caption) {
    ctx.font = '18px ' + serif;
    if (ctx.measureText(lines.at(-1) + char).width > 445) lines.push('');
    lines[lines.length - 1] += char;
  }
  lines.forEach((line, i) => {
    ctx.font = '18px ' + serif;
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    ctx.fillText(line, 49, (lines.length === 1 ? yStart + 25 : yStart + 13) + 23 * i, 445);
  });
}

function drawCard(canvas, readings, metric, info, from, to, data, caption, photo) {
  // Software rasterization preserves fine edge coverage when Chromium exports the PNG.
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  const ink = '#173f36', muted = '#586e62', paper = '#faf8f0', white = '#fffef5';
  const sans = '"Segoe UI", "Microsoft YaHei", sans-serif', serif = 'Georgia, "Songti SC", SimSun, serif';
  function text(value, x, y, size, color = ink, font = sans, align = 'left', maxWidth = 470) {
    ctx.font = size + 'px ' + font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, maxWidth);
    return Math.min(maxWidth, ctx.measureText(value).width);
  }
  const { lead, value, unit, story, note, label } = posterStory(readings, metric, info, data.preferences.stepsGoal);
  const figure = number(value, metric === 'sleep' || metric === 'rhr' ? 1 : 2);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 540, 675);
  ctx.fillStyle = '#244c45';
  ctx.fillRect(0, 0, 540, 294);
  if (photo) ctx.drawImage(photo, 0, 0, photo.width, photo.width * 294 / 540, 0, 0, 540, 294);
  const shade = ctx.createLinearGradient(0, 294, 480, 0);
  shade.addColorStop(0, '#0c2d29d9'); shade.addColorStop(0.6, '#102f3045'); shade.addColorStop(1, '#102f3000');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 540, 294);
  ctx.fillStyle = '#e3b77a';
  ctx.fillRect(35, 38, 22, 2);
  text('我的' + info.name + '手记', 67, 44, 15, white);
  text(lead, 34, 163, 24, white, serif);
  const width = text(figure, 30, 245, 79, white, serif, 'left', 397);
  text(unit, 43 + width, 242, 21, white);

  const period = (from === to ? from : from + '   —   ' + to).replaceAll('-', '.');
  text(period, 35, 333, 15, muted);
  text(story, 33, 374, 25, ink, serif);
  const trend = posterTrend(readings, from);
  text(info.name + '趋势 · ' + info.unit, 35, 433, 16);
  text(note, 505, 433, 14, muted, sans, 'right');

  const points = trend.points;
  const min = Math.min(...points.map(p => p.value)), max = Math.max(...points.map(p => p.value));
  const pad = Math.max((max - min) * 0.16, metric === 'weight' || metric === 'walking' ? 0.1 : 1);
  const tick = 10 ** Math.floor(Math.log10(pad));
  const low = Math.max(0, Math.floor((min - pad) / tick) * tick), high = Math.ceil((max + pad) / tick) * tick;
  const span = (Date.parse(to) - Date.parse(from)) / dayMs;
  const left = 96, right = 502, top = 455, bottom = caption ? 526 : 551;
  const x = day => span ? left + (right - left) * day / span : (left + right) / 2;
  const y = v => bottom - (v - low) / (high - low) * (bottom - top);
  for (const bound of [high, low]) {
    ctx.fillStyle = '#d9dfd3';
    ctx.fillRect(left, y(bound), right - left, 0.55);
    text(number(bound), left - 12, y(bound) + 4, 13, muted, sans, 'right', 56);
  }
  ctx.strokeStyle = ctx.fillStyle = colors[info.color];
  ctx.lineWidth = 1.15; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const xy = points.map(p => [x(p.day), y(p.value)]);
  const solid = new Path2D(), dashed = new Path2D();
  let previous;
  cubicSpans(xy, points[1]?.gapBefore, points.at(-1).gapBefore).forEach((spanSegment, i) => {
    const path = points[i + 1].gapBefore ? dashed : solid;
    if (path !== previous) path.moveTo(...xy[i]);
    path.bezierCurveTo(...spanSegment);
    previous = path;
  });
  ctx.stroke(solid);
  ctx.setLineDash([4, 3]);
  ctx.stroke(dashed);
  ctx.setLineDash([]);
  for (let i = 0; i < xy.length; i++) {
    if (xy.length > 1 && !points[i].gapBefore && !points[i + 1]?.gapBefore) continue;
    ctx.beginPath(); ctx.arc(...xy[i], 1.7, 0, 2 * Math.PI); ctx.fill();
  }
  text(monthDay(from), span ? left : x(0), bottom + 21, 12, muted, sans, span ? 'left' : 'center');
  if (span) text(monthDay(to), right, bottom + 21, 12, muted, sans, 'right');

  drawCaption(ctx, caption, 574, ink, serif);
  ctx.fillStyle = '#d7dccf'; ctx.fillRect(35, 629, 470, 0.75);
  text('共 ' + readings.length + ' 天记录', 35, 655, 13, muted);
  text('PersonalHealth', 505, 655, 16, ink, serif, 'right');
  canvas.setAttribute('aria-label', info.name + '手记，' + from + ' 至 ' + to + '，' + label + ' ' + figure + ' ' + unit +
    '，共 ' + readings.length + ' 天记录。' + story + (caption ? ' ' + caption : ''));
}

function formatShortDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const total = Math.round(seconds), h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  return h ? `${h}小时${m}分` : `${m}分${s ? s + '秒' : ''}`;
}

function drawRouteCard(canvas, record, route, caption, photo) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  const ink = '#173f36', muted = '#586e62', paper = '#faf8f0', white = '#fffef5';
  const sans = '"Segoe UI", "Microsoft YaHei", sans-serif', serif = 'Georgia, "Songti SC", SimSun, serif';
  function text(value, x, y, size, color = ink, font = sans, align = 'left', maxWidth = 470) {
    ctx.font = size + 'px ' + font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, maxWidth);
    return Math.min(maxWidth, ctx.measureText(value).width);
  }
  const { title } = workoutDisplay(record);
  const distanceKm = Number.isFinite(record.distanceKm) && record.distanceKm > 0
    ? record.distanceKm
    : route.distanceMeters > 0 ? route.distanceMeters / 1000 : null;
  const clock = instant => new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Singapore', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(instant));

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 540, 675);
  ctx.fillStyle = '#244c45';
  ctx.fillRect(0, 0, 540, 232);
  if (photo) ctx.drawImage(photo, 0, 0, photo.width, photo.width * 232 / 540, 0, 0, 540, 232);
  const shade = ctx.createLinearGradient(0, 232, 480, 0);
  shade.addColorStop(0, '#0c2d29e0'); shade.addColorStop(0.65, '#102f3055'); shade.addColorStop(1, '#102f3010');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 540, 232);

  ctx.fillStyle = '#e3b77a';
  ctx.fillRect(35, 34, 22, 2);
  text('运动路线手记 · ' + record.date.replaceAll('-', '.'), 67, 40, 14, white);
  text(title, 35, 112, 24, white, serif, 'left', 470);
  if (distanceKm !== null) {
    const w = text(number(distanceKm, 2), 32, 192, 72, white, serif, 'left', 360);
    text('km', 44 + w, 190, 21, white);
  } else {
    text(formatShortDuration(record.activeSeconds ?? record.elapsedSeconds), 32, 186, 48, white, serif, 'left', 450);
  }

  // Cartographic route panel
  const mapX = 35, mapY = 258, mapW = 470, mapH = caption ? 226 : 262;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(mapX, mapY, mapW, mapH, 14);
  ctx.fillStyle = '#f0f4e8';
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = '#e2e9d8';
  ctx.lineWidth = 0.7;
  for (let gx = mapX + 34; gx < mapX + mapW; gx += 34) {
    ctx.beginPath(); ctx.moveTo(gx, mapY); ctx.lineTo(gx, mapY + mapH); ctx.stroke();
  }
  for (let gy = mapY + 34; gy < mapY + mapH; gy += 34) {
    ctx.beginPath(); ctx.moveTo(mapX, gy); ctx.lineTo(mapX + mapW, gy); ctx.stroke();
  }
  const geometry = routeGeometry(route.points, mapW, mapH);
  for (const path of geometry.paths) {
    if (path.length < 2) continue;
    ctx.beginPath();
    path.forEach((p, idx) => idx === 0 ? ctx.moveTo(mapX + p.x, mapY + p.y) : ctx.lineTo(mapX + p.x, mapY + p.y));
    ctx.strokeStyle = '#ffffffcc'; ctx.lineWidth = 6.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#33745f'; ctx.lineWidth = 3.2;
    ctx.stroke();
  }
  const start = geometry.positions[0], end = geometry.positions.at(-1);
  if (start && end) {
    for (const [pt, fill, glyph] of [[start, '#3b6a48', '起'], [end, '#ba8954', '终']]) {
      ctx.beginPath(); ctx.arc(mapX + pt.x, mapY + pt.y, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = fill; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
      text(glyph, mapX + pt.x, mapY + pt.y + 3.2, 8.5, '#fff', sans, 'center', 20);
    }
  }
  // Scale bar
  const sx = mapX + 18, sy = mapY + mapH - 18;
  ctx.strokeStyle = '#7e9371'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(sx, sy - 4); ctx.lineTo(sx, sy); ctx.lineTo(sx + geometry.scalePixels, sy); ctx.lineTo(sx + geometry.scalePixels, sy - 4); ctx.stroke();
  const scaleText = geometry.scaleMeters >= 1000 ? number(geometry.scaleMeters / 1000, 1) + ' km' : number(geometry.scaleMeters, 0) + ' m';
  text(scaleText, sx, sy - 7, 10, '#6e8362');
  ctx.restore();
  ctx.strokeStyle = '#dfe7d5'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(mapX, mapY, mapW, mapH, 14); ctx.stroke();

  // Metrics strip
  const statsY = mapY + mapH + 30;
  const cols = [
    ['有效时长', formatShortDuration(record.activeSeconds ?? record.elapsedSeconds)],
    ['平均配速', record.averagePaceSecondsPerKm > 0 ? formatPace(record.averagePaceSecondsPerKm) + ' /km' : '—'],
    ['平均心率', Number.isFinite(record.averageHeartRate) ? Math.round(record.averageHeartRate) + ' 次/分' : (Number.isFinite(record.calories) ? Math.round(record.calories) + ' kcal' : '—')],
  ];
  cols.forEach(([label, val], idx) => {
    const cx = 35 + idx * 162;
    text(label, cx, statsY, 12, muted);
    text(val, cx, statsY + 26, 20, ink, serif, 'left', 150);
  });

  drawCaption(ctx, caption, 574, ink, serif);
  ctx.fillStyle = '#d7dccf'; ctx.fillRect(35, 629, 470, 0.75);
  text(`${clock(record.start)} – ${clock(record.end)}`, 35, 655, 13, muted);
  text('PersonalHealth', 505, 655, 16, ink, serif, 'right');
  canvas.setAttribute('aria-label', `${title}路线手记，${record.date}，${distanceKm !== null ? number(distanceKm, 2) + ' km' : ''}${caption ? '，' + caption : ''}`);
}

let landscape;
function loadLandscape() {
  if (!landscape) {
    const image = new Image();
    image.src = new URL('./share-landscape.webp', import.meta.url).href;
    landscape = image.decode().then(() => image).catch(() => null);
  }
  return landscape;
}

async function savePoster(canvas, name) {
  const invoke = window.__TAURI__?.core.invoke;
  if (invoke) {
    const [path, folder] = await invoke('save_share_image', { name, image: canvas.toDataURL('image/png').split(',')[1] });
    return { message: '已保存到 ' + path, folder };
  }
  if (window.showSaveFilePicker) {
    const file = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'PNG 图片', accept: { 'image/png': ['.png'] } }] });
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('无法生成 PNG 图片');
    const stream = await file.createWritable();
    await stream.write(blob);
    await stream.close();
    return { message: '已保存到刚选择的文件夹，文件名为 ' + file.name };
  }
  const a = document.createElement('a');
  a.download = name; a.href = canvas.toDataURL('image/png'); a.click();
  return { message: '请在浏览器的下载记录中查看 ' + name + ' 的保存位置。' };
}

export async function openShare(data, days, initialMetric, dailyMetrics) {
  const dialog = document.querySelector('#share-dialog'), form = dialog.querySelector('form');
  const { metric, from, to, caption } = form.elements;
  const canvas = form.querySelector('canvas'), save = form.querySelector('[data-save]'), folder = form.querySelector('[data-folder]');
  const close = form.querySelector('[data-close]');
  const message = form.querySelector('[role="status"]'), location = form.querySelector('[data-location]');
  const metrics = { weight: { name: '体重', unit: 'kg', color: 'green' }, steps: dailyMetrics.steps,
    walking: { name: '步行距离', unit: 'km', color: 'green' }, ...dailyMetrics };
  const photo = await loadLandscape();
  metric.replaceChildren(...Object.entries(metrics).map(([key, info]) => new Option(info.name, key)));
  metric.value = initialMetric; from.value = days[0].date; to.value = days.at(-1).date; caption.value = '';
  function preview() {
    const valid = Number.isFinite(from.valueAsNumber) && Number.isFinite(to.valueAsNumber) && from.valueAsNumber <= to.valueAsNumber;
    const info = metrics[metric.value];
    const readings = valid ? shareReadings(data, metric.value, from.value, to.value) : [];
    canvas.hidden = save.disabled = !readings.length;
    message.hidden = !!readings.length;
    message.textContent = valid ? '这段时间没有' + info.name + '记录。' : '请选择有效的起止日期。';
    location.textContent = ''; folder.hidden = true;
    if (readings.length) drawCard(canvas, readings, metric.value, info, from.value, to.value, data, caption.value.trim(), photo);
  }
  form.oninput = preview;
  folder.onclick = async () => {
    try { await window.__TAURI__.core.invoke('open_share_folder'); }
    catch (e) { location.textContent += '。打开文件夹失败。' + (e.message || e); }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (save.disabled) return;
    const controls = [metric, from, to, caption, save, close];
    controls.forEach(el => { el.disabled = true; });
    location.textContent = '正在保存…'; folder.hidden = true;
    try {
      const result = await savePoster(canvas, 'PersonalHealth-' + metrics[metric.value].name + '-' + from.value + '-' + to.value + '.png');
      location.textContent = result.message; folder.hidden = !result.folder;
    } catch (e) {
      location.textContent = e.name === 'AbortError' ? '已取消保存。' : '保存失败。' + (e.message || e);
    } finally {
      controls.forEach(el => { el.disabled = false; });
    }
  };
  close.onclick = () => dialog.close();
  dialog.oncancel = event => { if (close.disabled) event.preventDefault(); };
  preview();
  dialog.showModal();
}

export async function openRouteShare(record, route) {
  const dialog = document.querySelector('#route-share-dialog'), form = dialog.querySelector('form');
  const { caption } = form.elements;
  const canvas = form.querySelector('canvas'), save = form.querySelector('[data-save]'), folder = form.querySelector('[data-folder]');
  const close = form.querySelector('[data-close]'), location = form.querySelector('[data-location]');
  const photo = await loadLandscape();
  caption.value = '';
  const preview = () => {
    location.textContent = ''; folder.hidden = true;
    drawRouteCard(canvas, record, route, caption.value.trim(), photo);
  };
  form.oninput = preview;
  folder.onclick = async () => {
    try { await window.__TAURI__.core.invoke('open_share_folder'); }
    catch (e) { location.textContent += '。打开文件夹失败。' + (e.message || e); }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const controls = [caption, save, close];
    controls.forEach(el => { el.disabled = true; });
    location.textContent = '正在保存…'; folder.hidden = true;
    try {
      const result = await savePoster(canvas, `PersonalHealth-路线-${record.date}.png`);
      location.textContent = result.message; folder.hidden = !result.folder;
    } catch (e) {
      location.textContent = e.name === 'AbortError' ? '已取消保存。' : '保存失败。' + (e.message || e);
    } finally {
      controls.forEach(el => { el.disabled = false; });
    }
  };
  close.onclick = () => dialog.close();
  dialog.oncancel = event => { if (close.disabled) event.preventDefault(); };
  preview();
  dialog.showModal();
}
