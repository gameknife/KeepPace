import { routeGeometry } from './route-geometry.js';
import { formatPace } from './pace.js';
import { isWalkingType, workoutDisplay } from './assistant.js';
import { availableHeatmapYears, buildHeatmapGrid, hasMetricReading, HEATMAP_METRICS } from './heatmap.js';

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
    .filter(point => point.date >= from && point.date <= to && hasMetricReading(metric, point.value))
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

/**
 * Build a continuous chart series from calendar days:
 * - Only recorded days (excluding missing/unworn days) enter `measured` and rolling 7-day averages.
 * - Non-weight spans crossing missing days are flagged with `gapBefore: true` so curves interpolate
 *   across missing days without leaving blanks while visually distinguishing interpolated segments.
 */
export function buildTrendSeries(days, metric, { denseThreshold = 30 } = {}) {
  const isWeight = metric === 'weight';
  const measured = [];
  for (let index = 0; index < days.length; index++) {
    const value = days[index]?.[metric];
    if (hasMetricReading(metric, value)) {
      measured.push({ date: days[index].date, index, value });
    }
  }
  const dense = measured.length > denseThreshold;
  const averaged = dense && !isWeight;
  let hasGaps = false;

  const points = measured.map((pt, idx) => {
    let displayValue = pt.value;
    if (averaged) {
      let sum = 0;
      let count = 0;
      for (let j = idx; j >= 0 && pt.index - measured[j].index <= 3; j--) {
        sum += measured[j].value;
        count++;
      }
      for (let j = idx + 1; j < measured.length && measured[j].index - pt.index <= 3; j++) {
        sum += measured[j].value;
        count++;
      }
      displayValue = count ? sum / count : pt.value;
    }
    const gapBefore = idx > 0 && !isWeight && pt.index > measured[idx - 1].index + 1;
    if (gapBefore) hasGaps = true;
    return {
      date: pt.date,
      index: pt.index,
      value: pt.value,
      displayValue,
      gapBefore,
    };
  });

  return { measured, points, dense, averaged, hasGaps };
}

/** Split a continuous curve into full (for area fill), solid (consecutive), and dashed (interpolated) SVG paths. */
export function trendPaths(points, smooth, gapBeforeFlags = []) {
  if (!points.length) {
    return { fullPath: '', solidPath: '', dashedPath: '', spans: [], hasGaps: false };
  }
  const fmt = ([x, y]) => `${x},${y}`;
  if (points.length === 1) {
    const start = 'M' + fmt(points[0]);
    return { fullPath: start, solidPath: start, dashedPath: '', spans: [], hasGaps: false };
  }
  const spans = smooth ? cubicSpans(points) : null;
  const fullParts = ['M' + fmt(points[0])];
  const solidParts = [];
  const dashedParts = [];
  let prevTarget = null;
  let hasGaps = false;

  for (let i = 0; i < points.length - 1; i++) {
    const cmd = spans ? 'C' + spans[i].join(',') : 'L' + fmt(points[i + 1]);
    fullParts.push(cmd);
    const isGap = Boolean(gapBeforeFlags[i + 1]);
    if (isGap) hasGaps = true;
    const target = isGap ? dashedParts : solidParts;
    if (target !== prevTarget) target.push('M' + fmt(points[i]));
    target.push(cmd);
    prevTarget = target;
  }

  return {
    fullPath: fullParts.join(' '),
    solidPath: solidParts.join(' '),
    dashedPath: dashedParts.join(' '),
    spans: spans ?? [],
    hasGaps,
  };
}

/** Locate and linearly interpolate an interior missing day between two recorded points. */
export function interpolateSeriesAt(points, dayIndex) {
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (dayIndex > a.index && dayIndex < b.index) {
      const t = (dayIndex - a.index) / (b.index - a.index);
      return {
        segIdx: i,
        t,
        value: a.value + t * (b.value - a.value),
        displayValue: a.displayValue + t * (b.displayValue - a.displayValue),
      };
    }
  }
  return null;
}

/** Evaluate the exact SVG y coordinate on segment `segIdx` at parameter `t` in [0, 1]. */
export function evaluateCurveY(xy, spans, segIdx, t) {
  if (spans && spans.length > segIdx) {
    const y1 = xy[segIdx][1];
    const [, c1y, , c2y, , y2] = spans[segIdx];
    const u = 1 - t;
    return u * u * u * y1 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y2;
  }
  return xy[segIdx][1] + t * (xy[segIdx + 1][1] - xy[segIdx][1]);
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
  if (metric === 'steps' || metric === 'walking' || metric === 'distanceKm') {
    const story = metric === 'steps' && reached
      ? '有 ' + reached + ' 天，走到了 ' + number(goal) + ' 步。'
      : readings.length === 1 ? peakDay + '，记下了这一天的脚步。'
      : peakDay + '走得最远，一共 ' + number(peak.value) + ' ' + info.unit + '。';
    const note = metric === 'steps'
      ? '日均 ' + number(Math.round(average)) + ' 步'
      : '单日最远 ' + number(peak.value) + ' km';
    return { lead: '这段时间，一共走了', value: sum, unit: info.unit, story, note, label: '累计' + info.name };
  }
  if (metric === 'azm') {
    return {
      lead: '这段时间，累计活跃区间', value: Math.round(sum), unit: '分钟', label: '累计活跃区间',
      note: '日均 ' + number(average, 1) + ' 分钟',
      story: peakDay + '最投入，累计了 ' + number(Math.round(peak.value)) + ' 分钟活跃区间。',
    };
  }
  if (metric === 'totalCalories') {
    return {
      lead: '这段时间，日均消耗热量', value: Math.round(average), unit: 'kcal', label: '日均总消耗',
      note: '最高 ' + number(Math.round(peak.value)) + ' kcal',
      story: peakDay + '消耗最高，达到 ' + number(Math.round(peak.value)) + ' kcal。',
    };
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
  const metrics = {
    weight: { name: '体重', unit: 'kg', color: 'green' },
    steps: dailyMetrics.steps,
    walking: { name: '步行距离', unit: 'km', color: 'green' },
    distanceKm: { name: '全天距离', unit: 'km', color: 'blue' },
    azm: { name: '活跃区间', unit: '分钟', color: 'green' },
    totalCalories: { name: '每日总消耗', unit: 'kcal', color: 'orange' },
    ...dailyMetrics,
  };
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

export function drawHeatmapCard(canvas, grid, caption, photo) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  const ink = '#173f36', muted = '#586e62', paper = '#faf8f0', white = '#fffef5';
  const sans = '"Segoe UI", "Microsoft YaHei", sans-serif', serif = 'Georgia, "Songti SC", SimSun, serif';
  function text(value, x, y, size, color = ink, font = sans, align = 'left', maxWidth = 720) {
    ctx.font = size + 'px ' + font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, maxWidth);
    return Math.min(maxWidth, ctx.measureText(value).width);
  }

  const { info, stats } = grid;
  const period = `${grid.startDate.replaceAll('-', '.')}  —  ${grid.endDate.replaceAll('-', '.')}`;
  const isSleep = grid.metric === 'sleep';
  const heroFigure = isSleep
    ? number((stats.average ?? 0) / 60, 1)
    : info.formatTotal(stats.total).number;
  const heroUnit = isSleep ? '小时' : info.formatTotal(stats.total).unit;

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 800, 500);

  // Hero banner
  ctx.fillStyle = '#244c45';
  ctx.fillRect(0, 0, 800, 152);
  if (photo) {
    const srcH = Math.min(photo.height, photo.width * 152 / 800);
    ctx.drawImage(photo, 0, (photo.height - srcH) * 0.35, photo.width, srcH, 0, 0, 800, 152);
  }
  const shade = ctx.createLinearGradient(0, 152, 740, 0);
  shade.addColorStop(0, '#0c2d29e0');
  shade.addColorStop(0.55, '#102f3085');
  shade.addColorStop(1, '#102f3055');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 800, 152);

  ctx.fillStyle = '#e3b77a';
  ctx.fillRect(36, 30, 22, 2);
  text(`年度热力图 · ${grid.scopeLabel}`, 68, 35, 13, white);
  text(`我的年度${info.name}`, 36, 102, 31, white, serif, 'left', 410);
  text(period, 36, 129, 12, '#d9e5dc');

  text(info.heroLead, 764, 54, 13, '#dce6df', sans, 'right', 280);
  const unitW = text(heroUnit, 764, 118, 17, '#eef3ec', sans, 'right', 90);
  text(heroFigure, 756 - unitW, 120, 52, white, serif, 'right', 320);

  // Heatmap card
  const cardX = 36, cardY = 172, cardW = 728, cardH = 166;
  ctx.fillStyle = '#fffef9';
  ctx.strokeStyle = '#e1e7da';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 12);
  ctx.fill();
  ctx.stroke();

  const cols = Math.max(1, grid.weeks.length);
  const gridX = 74, gridY = 204;
  const maxGridW = cardX + cardW - 18 - gridX;
  const step = Math.min(12.5, maxGridW / cols);
  const gap = Math.max(1.8, step * 0.2);
  const cellSize = step - gap;
  const radius = Math.min(2.4, cellSize * 0.24);

  // Month labels
  for (const m of grid.months) {
    text(m.label, gridX + m.weekIndex * step, gridY - 9, 10, muted, sans, 'left', 40);
  }

  // Weekday labels (Mon, Wed, Fri)
  for (const [row, label] of [[0, '一'], [2, '三'], [4, '五']]) {
    text(label, gridX - 10, gridY + row * step + cellSize * 0.82, 10, muted, sans, 'right', 20);
  }

  // Grid cells
  grid.weeks.forEach((week, col) => {
    week.forEach((cell, row) => {
      if (!cell.inRange) return;
      ctx.fillStyle = info.palette[cell.level] ?? info.palette[0];
      ctx.beginPath();
      ctx.roundRect(gridX + col * step, gridY + row * step, cellSize, cellSize, radius);
      ctx.fill();
    });
  });

  // Card footer: description + legend
  const legendY = cardY + cardH - 18;
  const footerMeta = info.trackStreak === false
    ? `${info.description} · 共记录 ${stats.recordedDays} 天`
    : `${info.description} · 活跃 ${stats.activeDays} 天`;
  text(footerMeta, cardX + 18, legendY, 11, muted, sans, 'left', 420);
  const swatchSize = 9.5, swatchGap = 3.5;
  const rightEdge = cardX + cardW - 18;
  text('高', rightEdge, legendY, 10, muted, sans, 'right', 20);
  const swatchesEnd = rightEdge - 16;
  info.palette.forEach((fill, idx) => {
    const sx = swatchesEnd - (info.palette.length - idx) * (swatchSize + swatchGap);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(sx, legendY - 8.5, swatchSize, swatchSize, 2);
    ctx.fill();
  });
  const swatchesStart = swatchesEnd - info.palette.length * (swatchSize + swatchGap);
  text('低', swatchesStart - 5, legendY, 10, muted, sans, 'right', 20);

  // Stats strip
  const statsY = 368;
  const statCols = [
    ['记录天数', `${stats.recordedDays} 天`, info.trackStreak === false ? '有记录的夜晚' : `活跃 ${stats.activeDays} 天`],
    ['日均', stats.average !== null ? info.formatAvg(stats.average) : '—', '仅统计有记录日期'],
    ['单日最高', stats.maxDay ? info.formatValue(stats.maxDay.value) : '—', stats.maxDay ? monthDay(stats.maxDay.date) : '—'],
    ...(stats.longestStreak !== null ? [['最长连续', `${stats.longestStreak} 天`, '连续活跃天数']] : []),
  ];
  const colSpan = Math.floor(728 / statCols.length);
  statCols.forEach(([label, val, sub], idx) => {
    const sx = 36 + idx * colSpan;
    text(label, sx, statsY, 11, muted, sans, 'left', colSpan - 14);
    text(val, sx, statsY + 25, 20, ink, serif, 'left', colSpan - 10);
    text(sub, sx, statsY + 42, 10, '#7b8d7e', sans, 'left', colSpan - 10);
  });

  // Optional caption
  if (caption) {
    ctx.fillStyle = '#ba8954';
    ctx.fillRect(36, 426, 2, 22);
    text(caption, 48, 442, 15, ink, serif, 'left', 716);
  }

  // Footer
  ctx.fillStyle = '#d7dccf';
  ctx.fillRect(36, 462, 728, 0.75);
  text(`共 ${stats.recordedDays} 天记录`, 36, 484, 12, muted);
  text('PersonalHealth', 764, 484, 15, ink, serif, 'right');

  canvas.setAttribute(
    'aria-label',
    `${grid.scopeLabel}${info.name}年度热力图，${grid.startDate} 至 ${grid.endDate}，${info.heroLead} ${heroFigure} ${heroUnit}，共 ${stats.recordedDays} 天记录${caption ? '，' + caption : ''}`
  );
}

async function copyPoster(canvas) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    throw new Error('当前环境不支持直接复制图片，请点击「保存 PNG 图片」。');
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('无法生成 PNG 图片');
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  return '已复制图片到剪贴板，可直接粘贴分享。';
}

export async function openHeatmapShare(data, initialMetric = 'steps', initialScope = 'rolling') {
  const dialog = document.querySelector('#heatmap-share-dialog');
  const form = dialog.querySelector('form');
  const { metric, scope, caption } = form.elements;
  const canvas = form.querySelector('canvas');
  const save = form.querySelector('[data-save]');
  const copy = form.querySelector('[data-copy]');
  const folder = form.querySelector('[data-folder]');
  const close = form.querySelector('[data-close]');
  const message = form.querySelector('[role="status"]');
  const location = form.querySelector('[data-location]');

  const photo = await loadLandscape();
  metric.replaceChildren(...Object.values(HEATMAP_METRICS).map(info => new Option(info.name, info.key)));
  const years = availableHeatmapYears(data);
  scope.replaceChildren(
    new Option('近一年', 'rolling'),
    ...years.map(year => new Option(`${year} 年`, String(year)))
  );
  metric.value = HEATMAP_METRICS[initialMetric] ? initialMetric : 'steps';
  scope.value = years.includes(Number(initialScope)) ? String(initialScope) : 'rolling';
  caption.value = '';

  let currentGrid = null;
  function preview() {
    currentGrid = buildHeatmapGrid(data, metric.value, scope.value);
    const hasData = currentGrid.stats.recordedDays > 0;
    canvas.hidden = save.disabled = copy.disabled = !hasData;
    message.hidden = hasData;
    message.textContent = `这段时间没有${currentGrid.info.name}记录。`;
    location.textContent = '';
    folder.hidden = true;
    if (hasData) drawHeatmapCard(canvas, currentGrid, caption.value.trim(), photo);
  }

  form.oninput = preview;
  folder.onclick = async () => {
    try { await window.__TAURI__.core.invoke('open_share_folder'); }
    catch (e) { location.textContent += '。打开文件夹失败。' + (e.message || e); }
  };
  copy.onclick = async () => {
    if (copy.disabled) return;
    copy.disabled = true;
    location.textContent = '正在复制…';
    try {
      location.textContent = await copyPoster(canvas);
    } catch (e) {
      location.textContent = e.message || '复制失败，请保存 PNG 图片。';
    } finally {
      copy.disabled = !currentGrid?.stats.recordedDays;
    }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (save.disabled || !currentGrid) return;
    const controls = [metric, scope, caption, save, copy, close];
    controls.forEach(el => { el.disabled = true; });
    location.textContent = '正在保存…';
    folder.hidden = true;
    try {
      const scopeTag = currentGrid.scope === 'rolling' ? '近一年' : currentGrid.scope;
      const fileName = `PersonalHealth-年度热力图-${currentGrid.info.name}-${scopeTag}.png`;
      const result = await savePoster(canvas, fileName);
      location.textContent = result.message;
      folder.hidden = !result.folder;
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
