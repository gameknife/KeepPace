import { routeGeometry } from '/route-geometry.js';
import { createRouteMap } from '/route-map.js';
import { estimatePointPaces, formatPace } from '/pace.js';
import { dailyWeights, openHeatmapShare, openRouteShare, openShare, trendPath } from '/trend-image.js';
import { availableHeatmapYears, buildHeatmapGrid, HEATMAP_METRICS, HEATMAP_METRIC_KEYS } from '/heatmap.js';
import {
  assistantSignals, bodyMilestones, computeBaselines, computeBmi, computeSleepDip,
  dailyBriefing, isWalkingType, periodRecap, recoveryAssessment, relativeSyncText,
  sleepContextClues, TAG_META, tagCorrelations, weeklyAzmProgress, workoutDisplay,
  workoutTypeLabel,
} from '/assistant.js';

let activeRouteMap = null;
function disposeRouteMap() { activeRouteMap?.destroy(); activeRouteMap = null; }

const icons = {
  pulse: '<path d="M3 12h5l3-8 4 16 3-8h3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  steps: '<path d="M8 13c-3 0-5 3-3 6 1 2 4 2 5 0 1-2 0-5-2-6ZM15 4c-3 0-5 3-3 6 1 2 4 2 5 0 1-2 0-5-2-6Z"/><path d="m10 10 1 1m7 3 1 1"/>',
  moon: '<path d="M20 13a8 8 0 0 1-9-9 8.5 8.5 0 1 0 9 9Z"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  chart: '<path d="M4 4v16h16M7 14l4-4 4 3 5-7"/>',
  note: '<path d="M14 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-9M8 16l3-1L21 5l-3-3L8 12v4Z"/>',
  settings: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/><path d="m9 3-1 3-3 1-2 3 2 2-1 3 3 3 3-1 2 2 3-2 3 1 2-3-1-3 2-2-2-3-3-1-1-3Z"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 7a7 7 0 0 1 11.6-1L20 9M4 15l2.3 3A7 7 0 0 0 18 17"/>',
  arrow: '<path d="m9 5 7 7-7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  device: '<rect x="6" y="6" width="12" height="12" rx="4"/><path d="m8 6 1-4h6l1 4m-8 12 1 4h6l1-4M9 12h6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  share: '<path d="M12 15V3m-4 4 4-4 4 4M6 10H4v11h16V10h-2"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v1"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  scale: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M7 9a6 6 0 0 1 10 0l-2 4H9L7 9Zm5 0 2-2"/>',
  workout: '<path d="m3 9 6-6m6 18 6-6M7 5l12 12M5 7l12 12M2 12l2-2m10 12 2-2M8 2l2 2m10 10 2 2"/>',
  pin: '<path d="M12 21s-6-5.5-6-10.5a6 6 0 1 1 12 0C18 15.5 12 21 12 21Z"/><circle cx="12" cy="10.5" r="2.2"/>',
};
const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] ?? icons.pulse}</svg>`;
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const valid = value => value !== null && value !== undefined && Number.isFinite(value);
const average = values => { const numbers = values.filter(valid); return numbers.length ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : null; };
const valueText = (value, decimals = 0) => valid(value) ? value.toLocaleString('zh-CN', { maximumFractionDigits: decimals }) : '—';
const paceHTML = seconds => valid(seconds) && seconds > 0 ? `${formatPace(seconds)} <small>/km</small>` : '—';
const duration = minutes => valid(minutes) ? `${Math.floor(minutes / 60)}<small>小时</small>${Math.round(minutes % 60).toString().padStart(2, '0')}<small>分</small>` : '—';
const durationText = minutes => valid(minutes) ? `${Math.floor(minutes / 60)}小时${Math.round(minutes % 60)}分` : '—';
const clock = instant => new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Singapore', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(instant));
const dateLabel = (date, options = { month: 'long', day: 'numeric' }) => new Intl.DateTimeFormat('zh-CN', { ...options, timeZone: 'Asia/Singapore' }).format(new Date(`${date}T12:00:00+08:00`));
const shiftDate = (date, delta) => new Date(Date.parse(`${date}T12:00:00Z`) + delta * 86400000).toISOString().slice(0, 10);
const weekDay = date => dateLabel(date, { weekday: 'short' }).replace('周', '');
const sumPresent = values => { const known = values.filter(valid); return known.length ? known.reduce((sum, value) => sum + value, 0) : null; };
const secondsText = seconds => {
  if (!valid(seconds)) return '—';
  const total = Math.round(seconds), hours = Math.floor(total / 3600), minutes = Math.floor(total % 3600 / 60), remainder = total % 60;
  return `${hours ? hours + '小时' : ''}${minutes || !hours ? minutes + '分' : ''}${remainder ? remainder + '秒' : ''}`;
};

const metricInfo = {
  steps: { name: '步数', icon: 'steps', unit: '步', color: 'green', key: 'steps' },
  sleep: { name: '主睡眠', icon: 'moon', unit: '分钟', color: 'purple', key: 'sleep' },
  rhr: { name: '静息心率', icon: 'heart', unit: '次/分', color: 'orange', key: 'rhr' },
  hrv: { name: '心率变异性', icon: 'pulse', unit: '毫秒', color: 'blue', key: 'hrv' },
};
const rangePresets = [7, 30, 90];
const maxRangeDays = 365;
const AUTO_SYNC_INTERVAL_MS = 30 * 60 * 1000;
const chartWidth = matchMedia('(max-width: 760px)');

const mapTones = [['sage', '森系'], ['minimal', '素雅'], ['original', '原色']];
const savedMapTone = localStorage.getItem('personalHealth.mapTone');
const state = {
  data: null, selected: null, view: 'overview', metric: 'steps', rangeChoice: 7, customDays: 180,
  heatmapMetric: 'steps', heatmapScope: 'rolling',
  workoutType: 'all', workoutOnlyDay: false, workoutOnlyGps: false,
  workoutLayout: localStorage.getItem('personalHealth.workoutLayout') === 'table' ? 'table' : 'cards',
  mapTone: mapTones.some(([id]) => id === savedMapTone) ? savedMapTone : 'sage',
  routes: new Map(), swims: new Map(), intraday: new Map(), intradayLoading: new Set(), intradayErrors: new Map(),
  silentSync: false, pendingAutoJournal: false,
  get range() { return this.rangeChoice === 'custom' ? this.customDays : this.rangeChoice; },
};
const $ = selector => document.querySelector(selector);

async function api(url, options = {}) {
  if (window.__TAURI__) return (await import('./native.js')).nativeApi(url, options);
  const response = await fetch(url, { ...options, headers: { 'Content-Type': 'application/json', 'X-Local-Request': '1', ...options.headers } });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error ?? '请求未完成，请重试。'), { code: data.code, status: response.status });
  return data;
}

async function load() {
  state.data = await api('/api/dashboard');
  state.data.weights ??= [];
  state.data.workouts ??= [];
  state.data.cachedRouteIds ??= [];
  state.data.cachedSwimIds ??= [];
  state.selected ??= state.data.days.at(-1)?.date ?? state.data.today;
  render();
  if (state.pendingAutoJournal) {
    state.pendingAutoJournal = false;
    openJournal();
  }
}

function maybeAutoSync() {
  const data = state.data;
  if (!data?.autoSyncEligible || data.sync?.running) return;
  if (sessionStorage.getItem('personalHealth.autoSynced')) return;
  const age = data.lastSync ? Date.now() - Date.parse(data.lastSync) : Infinity;
  if (!Number.isFinite(age) || age > AUTO_SYNC_INTERVAL_MS) {
    sessionStorage.setItem('personalHealth.autoSynced', '1');
    startSync(false, false, { silent: true });
  }
}

function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 3600);
}

function selectedDay() { return state.data.days.find(day => day.date === state.selected) ?? { date: state.selected }; }
function hasCachedRoute(id) { return state.routes.has(id) || state.data.cachedRouteIds.includes(id); }

function restoreRange() {
  const saved = localStorage.getItem(`personalHealth.range.${state.view}`);
  const custom = Number(localStorage.getItem(`personalHealth.customDays.${state.view}`));
  state.customDays = Number.isInteger(custom) && custom >= 1 && custom <= maxRangeDays ? custom : 180;
  state.rangeChoice = saved === 'custom' ? saved
    : rangePresets.includes(Number(saved)) ? Number(saved)
    : state.view === 'body' ? 90 : state.view === 'activity' ? 30 : 7;
}

function chooseRange(choice) {
  state.rangeChoice = choice;
  localStorage.setItem(`personalHealth.range.${state.view}`, choice);
  render();
  ([...document.querySelectorAll('[data-range]')].find(button => button.dataset.range === String(choice)))?.focus();
}

function openRange() {
  const dialog = $('#range-dialog');
  dialog.innerHTML = `<form>
    <div class="dialog-heading"><h2 id="range-title">自定义天数</h2><button type="button" class="icon-button" data-close aria-label="关闭">${icon('close')}</button></div>
    <label class="form-label">最近多少天<input name="days" type="number" min="1" max="${maxRangeDays}" step="1" value="${state.customDays}" required autofocus><small>可选 1–${maxRangeDays} 天</small></label>
    <div class="dialog-actions"><button type="button" class="button secondary" data-close>取消</button><button class="button primary" type="submit">应用范围</button></div>
  </form>`;
  dialog.querySelectorAll('[data-close]').forEach(button => button.onclick = () => dialog.close());
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault();
    const days = event.currentTarget.elements.days.valueAsNumber;
    state.customDays = days;
    localStorage.setItem(`personalHealth.customDays.${state.view}`, state.customDays);
    dialog.close();
    chooseRange('custom');
    if (state.data.autoSyncEligible && !state.data.sync.running && days > 90) {
      const earliest = state.data.days[0]?.date;
      const targetStart = shiftDate(state.data.today, 1 - days);
      if (!earliest || earliest > targetStart) startSync(false, false, { silent: true, days });
    }
  };
  dialog.showModal();
  dialog.querySelector('input').select();
}

function periodDays() {
  const end = state.data.days.at(-1)?.date ?? state.data.today;
  const byDate = new Map(state.data.days.map(day => [day.date, day]));
  return Array.from({ length: state.range }, (_, index) => {
    const date = shiftDate(end, index - state.range + 1);
    return byDate.get(date) ?? { date };
  });
}

function rangeRecords(records) {
  const days = periodDays();
  return records.filter(record => record.date >= days[0].date && record.date <= days.at(-1).date);
}

function mainSleep(date = state.selected) {
  return state.data.sleep.filter(sleep => sleep.date === date && sleep.main).sort((a, b) => (b.minutes ?? -1) - (a.minutes ?? -1))[0];
}

function viewHeader() {
  const data = state.data;
  if (state.view === 'overview') {
    const brief = dailyBriefing(data, state.selected);
    const dateSub = `${dateLabel(state.selected, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}${state.selected === data.today ? ' · 今天' : ''}`;
    return { eyebrow: dateSub, title: brief.headline, subtitle: brief.subline };
  }
  if (state.view === 'activity') {
    const records = rangeRecords(data.workouts);
    const totalKm = sumPresent(records.map(record => record.distanceKm));
    const gpsCount = records.filter(record => record.hasGps === true || hasCachedRoute(record.id)).length;
    const parts = [`近 ${state.range} 天锻炼 ${records.length} 次`];
    if (valid(totalKm) && totalKm > 0) parts.push(`累计 ${valueText(totalKm, 1)} km`);
    if (gpsCount) parts.push(`含 ${gpsCount} 条路线`);
    return { eyebrow: `近 ${state.range} 天`, title: '运动与足迹', subtitle: parts.join(' · ') };
  }
  if (state.view === 'sleep') {
    const day = selectedDay();
    const parts = [];
    if (valid(day.sleep)) parts.push(`主睡眠 ${durationText(day.sleep)}`);
    if (valid(day.rhr)) parts.push(`静息心率 ${day.rhr}`);
    if (valid(day.hrv)) parts.push(`HRV ${valueText(day.hrv, 1)} ms`);
    return { eyebrow: dateLabel(state.selected, { month: 'long', day: 'numeric', weekday: 'long' }), title: '睡眠与恢复', subtitle: parts.join(' · ') || '选择有记录的日期查看详情' };
  }
  const latest = data.weights.at(-1);
  const first = data.weights[0];
  const parts = [];
  if (latest) parts.push(`最新体重 ${valueText(latest.kg, 1)} kg`);
  if (first && latest && first.id !== latest.id) {
    const delta = latest.kg - first.kg;
    if (Math.abs(delta) >= 0.05) parts.push(`累计${delta < 0 ? '轻了' : '重了'} ${valueText(Math.abs(delta), 1)} kg`);
  }
  return { eyebrow: `近 ${state.range} 天`, title: '身体与趋势', subtitle: parts.join(' · ') || '观察长期体重与日常节律' };
}

function render() {
  const data = state.data;
  const head = viewHeader();
  const navItems = [
    ['overview', 'sun', '今天'],
    ['activity', 'workout', '运动与足迹'],
    ['sleep', 'moon', '睡眠与恢复'],
    ['body', 'scale', '身体与趋势'],
  ];
  const syncLabel = data.sync.running ? '同步中…' : data.connected === false ? '连接 Google Health' : relativeSyncText(data.lastSync);
  const syncButtonClass = data.connected === false ? 'button primary' : `button quiet-sync ${data.sync.running ? 'is-syncing' : ''}`;
  const isPastDay = state.selected !== (data.days.at(-1)?.date ?? data.today);

  $('#app').innerHTML = `
    <aside class="sidebar">
      <a class="brand" href="#overview" aria-label="PersonalHealth 首页"><span class="brand-mark">${icon('pulse')}</span><span>Personal<span class="brand-light">Health</span></span></a>
      <nav aria-label="主导航">${navItems.map(([id, glyph, title]) => `<button class="nav-item ${state.view === id ? 'active' : ''}" data-view="${id}" aria-label="${title}" ${state.view === id ? 'aria-current="page"' : ''}>${icon(glyph)}<span>${title}</span></button>`).join('')}</nav>
      <div class="sidebar-bottom">
        <button class="device-card ${data.sync.running ? 'is-syncing' : ''}" id="sidebar-sync" aria-label="刷新数据" ${data.sync.running ? 'disabled' : ''}>
          <div class="device-glyph">${icon('device')}</div>
          <div><strong>Fitbit Air</strong><span><i class="status-dot ${data.connected === false ? 'offline' : ''}"></i> ${escape(syncLabel)}</span></div>
        </button>
        <button class="nav-item" data-settings aria-label="偏好与数据">${icon('settings')}<span>偏好与数据</span></button>
      </div>
    </aside>
    <div class="workspace">
      <main class="view-${state.view}">
        <header class="page-heading">
          <div class="heading-copy">
            <div class="heading-date">${escape(head.eyebrow)}</div>
            <h1>${escape(head.title)}</h1>
            <p>${escape(head.subtitle)}</p>
          </div>
          <div class="heading-actions">
            <button class="button secondary" id="share-button">${icon('share')} 分享手记</button>
            <button class="${syncButtonClass}" id="sync-button" ${data.sync.running ? 'disabled' : ''} title="${data.connected === false ? '连接 Google Health' : '同步最新数据'}">${icon('refresh')} <span>${data.connected === false ? '连接 Google Health' : data.sync.running ? '同步中…' : '同步'}</span></button>
          </div>
        </header>
        <div id="sync-message">${syncMessage()}</div>
        ${toolbarSection(isPastDay)}
        ${state.view === 'overview' ? overviewPage() : ''}
        ${state.view === 'activity' ? activityPage() : ''}
        ${state.view === 'sleep' ? sleepPage() : ''}
        ${state.view === 'body' ? bodyPage() : ''}
      </main>
    </div>`;
  bind();
}

function toolbarSection(isPastDay) {
  if (state.view === 'overview') return '';
  const showDayStrip = state.view === 'sleep';
  const rangeControls = `<div class="segmented" role="group" aria-label="显示时间范围">${[...rangePresets, 'custom'].map(range => {
    const selected = state.rangeChoice === range;
    const label = range === 'custom' ? (selected ? `自定义 · ${state.customDays} 天` : '自定义') : `${range} 天`;
    return `<button data-range="${range}" class="${selected ? 'selected' : ''}" aria-pressed="${selected}">${label}</button>`;
  }).join('')}</div>`;
  const strip = showDayStrip ? `<div class="day-strip" aria-label="选择日期">${periodDays().slice(-7).map(day => `<button data-date="${day.date}" class="day-pill ${state.selected === day.date ? 'selected' : ''}"><span>${weekDay(day.date)}</span><strong>${Number(day.date.slice(-2))}</strong><i class="${valid(day.steps) || valid(day.sleep) ? 'has-data' : ''}"></i>${state.selected === day.date && day.date === state.data.today ? '<em>今天</em>' : ''}</button>`).join('')}${isPastDay ? `<button class="text-button date-reset" id="latest-day">回到最新 ${icon('arrow')}</button>` : ''}</div>` : '';
  return `<section class="date-toolbar">${showDayStrip ? `<div class="date-title">${icon('sun')}<strong>${dateLabel(state.selected)}</strong><span>${state.selected === state.data.today ? '今天' : '周' + weekDay(state.selected)}</span></div>` : '<div class="date-title"><strong>时间范围</strong></div>'}${rangeControls}${isPastDay && showDayStrip ? `<button class="text-button date-reset" id="latest-day">回到最新 ${icon('arrow')}</button>` : ''}</section>${strip}`;
}

function syncMessage() {
  const sync = state.data.sync;
  if (!sync.running && !sync.error && state.data.connected === false) return '<div class="notice"><span>在系统浏览器中确认 Google Health 授权后会自动同步。允许读取运动 GPS 后可查看路线。</span></div>';
  if (sync.error && (!state.silentSync || /授权已失效|重新连接/.test(sync.error))) return `<div class="notice error">${icon('info')}<span>${escape(sync.error)}</span><button class="text-button" id="reconnect">重新连接</button></div>`;
  if (sync.running && (sync.kind === 'login' || sync.kind === 'gps-login')) return `<div class="notice">${icon('info')}<span>请在浏览器中完成授权。运动 GPS 只读权限用于显示路线。</span></div>`;
  if (sync.running && !state.silentSync) return `<div class="notice">${icon('refresh')}<span>正在更新最近 ${sync.days ?? 90} 天的健康记录…</span></div>`;
  return '';
}

function overviewPage() {
  return `
    ${annualHeatmapPanel()}
    ${metricCards()}
    <div class="quick-row">${quickCheckinPanel()}${todayHighlightsPanel()}</div>
    <div class="overview-grid">${trendPanel(true)}${insightsPanel()}</div>
    ${intradayPanel()}
  `;
}

function metricCards() {
  const day = selectedDay();
  const previous = state.data.days.find(item => item.date === shiftDate(state.selected, -1));
  const baselines = computeBaselines(state.data.days, state.selected, state.data.today);
  const preferences = state.data.preferences;
  return `<section class="metrics-grid" style="--metric-count:${preferences.visibleMetrics.length}" aria-label="每日健康指标">${preferences.visibleMetrics.map(key => {
    const info = metricInfo[key];
    const value = day[key];
    const delta = valid(value) && valid(previous?.[key]) ? value - previous[key] : null;
    let caption = '';
    if (key === 'steps' && state.selected === state.data.today && valid(value)) {
      const rem = preferences.stepsGoal - value;
      caption = rem <= 0 ? '今日目标已达成' : `还差 ${valueText(rem)} 步`;
    } else if (delta !== null) {
      const rounded = key === 'sleep' ? Math.round(delta) : key === 'hrv' ? Math.round(delta * 10) / 10 : Math.round(delta);
      caption = rounded === 0 ? '与前一日持平' : `较前一日 ${rounded > 0 ? '+' : ''}${key === 'sleep' ? `${rounded} 分钟` : valueText(rounded, key === 'hrv' ? 1 : 0) + ' ' + info.unit}`;
    } else if (valid(value) && valid(baselines[key])) {
      const diff = value - baselines[key];
      if (Math.abs(diff) < (key === 'steps' ? 200 : key === 'sleep' ? 10 : 1)) caption = '与平时持平';
      else caption = `比平时${diff > 0 ? '高' : '低'} ${key === 'sleep' ? Math.round(Math.abs(diff)) + ' 分钟' : valueText(Math.abs(diff), key === 'hrv' ? 1 : 0)}`;
    }
    const values = periodDays().slice(-7).map(item => item[key]);
    return `<button class="metric-card ${info.color} ${state.metric === key ? 'metric-active' : ''}" data-metric="${key}" aria-label="查看${info.name}趋势"><div class="metric-label"><span class="metric-icon">${icon(info.icon)}</span>${info.name}${key === 'hrv' ? '<span class="metric-abbr">HRV</span>' : ''}</div><div class="metric-number">${key === 'sleep' ? duration(value) : `${valueText(value, key === 'hrv' ? 1 : 0)}<small>${info.unit}</small>`}</div><div class="metric-caption">${caption || '&nbsp;'}</div><div class="metric-spark">${sparkline(values, info.color)}</div>${key === 'steps' ? `<div class="mini-progress"><i style="width:${Math.min(100, 100 * (value ?? 0) / preferences.stepsGoal)}%"></i></div><span class="goal-label">目标 ${valueText(preferences.stepsGoal)} 步</span>` : ''}</button>`;
  }).join('')}</section>`;
}

function sparkline(values, color) {
  const present = values.filter(valid);
  if (!present.length) return '';
  const min = Math.min(...present), span = Math.max(...present) - min || 1;
  const points = values.map((value, index) => valid(value) ? `${index * 17},${32 - (value - min) / span * 24}` : null);
  const segments = []; let current = [];
  for (const point of points) { if (point === null) { if (current.length) segments.push(current); current = []; } else current.push(point); }
  if (current.length) segments.push(current);
  return `<svg viewBox="-2 -2 108 40" class="spark ${color}" aria-hidden="true">${segments.map(segment => `<polyline points="${segment.join(' ')}" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}</svg>`;
}

function quickCheckinPanel() {
  const note = state.data.notes.find(item => item.date === state.selected) ?? { date: state.selected, text: '', tags: [] };
  const totalNotes = state.data.notes.filter(item => item.text || item.tags.length).length;
  const heading = state.selected === state.data.today ? '今天怎么样' : `${dateLabel(state.selected)} 随手记`;
  return `<section class="panel checkin-panel" aria-label="随手记">
    <div class="panel-heading">
      <div><h2>${heading}</h2></div>
      <div class="checkin-actions">
        ${totalNotes ? `<button class="text-button" id="open-journal">全部记录 (${totalNotes})</button>` : ''}
        <button class="text-button" data-note-date="${state.selected}">${icon('note')} 详细写</button>
      </div>
    </div>
    <div class="quick-tags" role="group" aria-label="快捷生活标签">
      ${Object.entries(TAG_META).map(([key, meta]) => {
        const active = note.tags.includes(key);
        return `<button type="button" class="quick-tag ${active ? 'active' : ''}" data-quick-tag="${key}" aria-pressed="${active}"><span>${meta.icon}</span>${meta.label}</button>`;
      }).join('')}
    </div>
    <form class="quick-note-form" id="quick-note-form">
      <input name="text" maxlength="1000" value="${escape(note.text)}" placeholder="随手记一句感受，回车保存…" aria-label="今日随手记">
      <button type="submit" class="button secondary quick-save-btn">保存</button>
    </form>
  </section>`;
}

function todayHighlightsPanel() {
  const workouts = state.data.workouts.filter(record => record.date === state.selected);
  const weight = state.data.weights.filter(record => record.date <= state.selected).at(-1);
  const prevWeight = weight ? state.data.weights.filter(record => record.date < weight.date).at(-1) : null;
  const weightDelta = weight && prevWeight ? weight.kg - prevWeight.kg : null;
  const sleep = mainSleep();
  const day = selectedDay();
  const baselines = computeBaselines(state.data.days, state.selected, state.data.today);
  const assessment = recoveryAssessment(day, baselines);
  const palette = { AWAKE: '#d9b27b', REM: '#b5a6dc', LIGHT: '#8171b4', DEEP: '#4e3e7e' };
  const stageTotal = sleep ? Math.max(1, ['DEEP', 'LIGHT', 'REM', 'AWAKE'].reduce((sum, k) => sum + (sleep.summary[k] ?? 0), 0)) : 0;

  return `<div class="highlights-stack" aria-label="当日摘要">
    ${sleep ? `<button type="button" class="panel highlight-sleep" id="sleep-detail">
      <div class="highlight-sleep-top">
        <span>${icon('moon')} ${state.selected === state.data.today ? '昨晚睡眠' : '当晚睡眠'} · ${clock(sleep.start)}–${clock(sleep.end)}</span>
        <div class="highlight-sleep-right">
          ${assessment.status !== 'none' ? `<em class="status-pill status-${assessment.status}">${escape(assessment.label)}</em>` : ''}
          <strong>${durationText(sleep.minutes)}</strong>
        </div>
      </div>
      <div class="sleep-ratio-bar compact" aria-label="睡眠分期比例">
        ${['DEEP', 'LIGHT', 'REM', 'AWAKE'].map(key => {
          const mins = sleep.summary[key] ?? 0;
          return mins ? `<i style="width:${(mins / stageTotal) * 100}%;background:${palette[key]}"></i>` : '';
        }).join('')}
      </div>
    </button>` : ''}
    <section class="panel highlights-panel">
      <div class="highlight-block">
        <div class="highlight-head">
          <span>${icon('workout')} ${state.selected === state.data.today ? '今日锻炼' : '当天锻炼'}</span>
          <button class="text-button" data-open-view="activity">全部 ${icon('arrow')}</button>
        </div>
        ${workouts.length ? `<div class="mini-workout-list">${workouts.slice(0, 2).map(record => {
          const { title } = workoutDisplay(record);
          const hasRoute = record.hasGps === true || hasCachedRoute(record.id);
          const bits = [secondsText(record.activeSeconds ?? record.elapsedSeconds)];
          if (valid(record.distanceKm) && record.distanceKm > 0) bits.unshift(`${valueText(record.distanceKm, 2)} km`);
          return `<button class="mini-workout-item" data-workout="${record.id}">
            <div><strong>${escape(title)}</strong>${hasRoute ? '<span class="gps-session-badge">路线</span>' : ''}</div>
            <span>${bits.join(' · ')}</span>
          </button>`;
        }).join('')}</div>` : `<p class="quiet-empty">${state.selected === state.data.today ? '今天还没记录锻炼' : '当天没有锻炼记录'}</p>`}
      </div>
      <button class="highlight-weight" data-open-view="body">
        <div><span>${icon('scale')} 最近体重</span><strong>${weight ? valueText(weight.kg, 1) + '<small> kg</small>' : '—'}</strong></div>
        <div class="highlight-weight-meta">
          <span>${weight ? dateLabel(weight.date) : '尚未称重'}</span>
          ${weightDelta !== null && Math.abs(weightDelta) >= 0.05 ? `<em class="${weightDelta < 0 ? 'down' : 'up'}">${weightDelta > 0 ? '+' : ''}${valueText(weightDelta, 1)} kg</em>` : ''}
        </div>
      </button>
    </section>
  </div>`;
}

function intradayPanel() {
  const date = state.selected;
  const cached = state.intraday.get(date);
  const loading = state.intradayLoading.has(date);
  const error = state.intradayErrors.get(date);
  const sleep = mainSleep(date);
  const day = selectedDay();

  if (!cached) {
    return `<section class="panel intraday-panel" aria-label="24 小时日内节律与久坐">
      <div class="panel-heading">
        <div>
          <h2>${date === state.data.today ? '今日' : dateLabel(date)} 24 小时节律与久坐</h2>
          <p>按需读取小时级步数、心率波动、久坐时段与夜间心率下探，并缓存在本机</p>
        </div>
        <button type="button" class="button secondary" data-load-intraday="${date}" ${loading ? 'disabled' : ''}>${loading ? '读取中…' : '查看 24 小时节律'}</button>
      </div>
      ${error ? `<p class="intraday-error">${escape(error)}</p>` : ''}
    </section>`;
  }

  const hours = cached.hours ?? [];
  const maxSteps = Math.max(500, ...hours.map(h => h.steps ?? 0));
  const hrVals = hours.flatMap(h => [h.hrMin, h.hrAvg, h.hrMax]).filter(valid);
  const hrMin = hrVals.length ? Math.max(35, Math.floor((Math.min(...hrVals) - 5) / 5) * 5) : 50;
  const hrMax = hrVals.length ? Math.ceil((Math.max(...hrVals) + 5) / 5) * 5 : 120;
  const W = 720, H = 170, padL = 36, padR = 36, padT = 16, padB = 26;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const colW = plotW / 24;
  const hrY = v => padT + (1 - (v - hrMin) / Math.max(1, hrMax - hrMin)) * plotH;

  const stepBars = hours.map((h, i) => {
    const x = padL + i * colW + 4;
    const w = Math.max(4, colW - 8);
    const barH = valid(h.steps) ? Math.round((h.steps / maxSteps) * plotH) : 0;
    const y = padT + plotH - barH;
    const tip = `${String(h.hour).padStart(2, '0')}:00 · ${valid(h.steps) ? valueText(h.steps) + ' 步' : '无步数'}${valid(h.hrAvg) ? ` · 心率 ${valueText(h.hrAvg, 0)} (${h.hrMin ?? '—'}–${h.hrMax ?? '—'})` : ''}`;
    return `<g><rect x="${x}" y="${y}" width="${w}" height="${barH}" rx="2.5" class="intraday-step-bar"><title>${escape(tip)}</title></rect></g>`;
  }).join('');

  const hrPts = hours
    .map((h, i) => valid(h.hrAvg) ? [padL + i * colW + colW / 2, hrY(h.hrAvg), h] : null);
  const hrSegments = [];
  let cur = [];
  for (const pt of hrPts) {
    if (!pt) { if (cur.length) hrSegments.push(cur); cur = []; }
    else cur.push(pt);
  }
  if (cur.length) hrSegments.push(cur);
  const hrLines = hrSegments.map(seg => seg.length > 1
    ? `<polyline points="${seg.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}" fill="none" class="intraday-hr-line"/>`
    : `<circle cx="${seg[0][0].toFixed(1)}" cy="${seg[0][1].toFixed(1)}" r="2.5" class="intraday-hr-dot"/>`
  ).join('');
  const hrDots = hrPts.filter(Boolean).map(([cx, cy, h]) =>
    `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="2.6" class="intraday-hr-dot"><title>${String(h.hour).padStart(2, '0')}:00 · 心率均 ${valueText(h.hrAvg, 1)} (${h.hrMin ?? '—'}–${h.hrMax ?? '—'} 次/分)</title></circle>`
  ).join('');

  const hourTicks = [0, 4, 8, 12, 16, 20, 23].map(h =>
    `<text x="${padL + h * colW + colW / 2}" y="${H - 6}" text-anchor="middle" class="chart-axis">${String(h).padStart(2, '0')}:00</text>`
  ).join('');
  const hrAxis = [hrMin, Math.round((hrMin + hrMax) / 2), hrMax].map(v =>
    `<text x="${W - padR + 6}" y="${hrY(v) + 4}" class="chart-axis">${v}</text>`
  ).join('');

  const longestSeg = (cached.sedentary ?? []).reduce((best, item) => (!best || item.minutes > best.minutes) ? item : best, null);
  const dip = computeSleepDip(cached, sleep, day.rhr);

  return `<section class="panel intraday-panel" aria-label="24 小时日内节律与久坐">
    <div class="panel-heading">
      <div>
        <h2>${date === state.data.today ? '今日' : dateLabel(date)} 24 小时节律与久坐</h2>
        <p>绿柱为每小时步数，橙线为每小时平均心率</p>
      </div>
      <button type="button" class="text-button" data-refresh-intraday="${date}" ${loading ? 'disabled' : ''}>${icon('refresh')} ${loading ? '更新中…' : '刷新'}</button>
    </div>
    <div class="intraday-chart-wrap">
      <svg viewBox="0 0 ${W} ${H}" class="intraday-svg" role="img" aria-label="24 小时步数与心率分布">
        <line x1="${padL}" x2="${W - padR}" y1="${padT + plotH}" y2="${padT + plotH}" class="chart-gridline"/>
        <line x1="${padL}" x2="${W - padR}" y1="${padT + plotH / 2}" y2="${padT + plotH / 2}" class="chart-gridline"/>
        ${stepBars}${hrLines}${hrDots}${hourTicks}${hrAxis}
      </svg>
    </div>
    <div class="intraday-stats">
      <div>
        <span>总久坐时长</span>
        <strong>${cached.totalSedentaryMinutes ? durationText(cached.totalSedentaryMinutes) : '—'}</strong>
        <small>${cached.sedentary?.length ? `共 ${cached.sedentary.length} 段` : '无久坐记录'}</small>
      </div>
      <div>
        <span>最长连续久坐</span>
        <strong>${cached.longestSedentaryMinutes ? `${cached.longestSedentaryMinutes} 分钟` : '—'}</strong>
        <small>${longestSeg ? `${clock(longestSeg.start)}–${clock(longestSeg.end)}` : '—'}</small>
      </div>
      <div>
        <span>夜间心率下探</span>
        <strong>${dip && valid(dip.dipPercent) ? `${dip.dipPercent > 0 ? '-' : '+'}${Math.abs(dip.dipPercent)}%` : '—'}</strong>
        <small>${dip ? `睡时均 ${dip.sleepAvg}${valid(dip.belowRefPercent) ? ` · ${dip.belowRefPercent}% 低于静息` : ''}` : '需同日主睡眠与心率'}</small>
      </div>
    </div>
  </section>`;
}

async function fetchIntraday(date, refresh = false) {
  if (state.intradayLoading.has(date)) return;
  state.intradayLoading.add(date);
  state.intradayErrors.delete(date);
  render();
  try {
    const result = await api(`/api/intraday/${date}`, { method: 'POST', body: JSON.stringify({ refresh }) });
    state.intraday.set(date, result);
  } catch (error) {
    state.intradayErrors.set(date, error.message);
  } finally {
    state.intradayLoading.delete(date);
    render();
  }
}

function sleepPreviewStrip() {
  const sleep = mainSleep();
  if (!sleep) return '';
  const day = selectedDay();
  const baselines = computeBaselines(state.data.days, state.selected, state.data.today);
  const assessment = recoveryAssessment(day, baselines);
  const naps = state.data.sleep.filter(session => session.date === state.selected && session.nap);
  const napMins = naps.reduce((sum, nap) => sum + (nap.minutes ?? 0), 0);
  const stageNames = { AWAKE: '清醒', REM: '快速眼动', LIGHT: '浅睡', DEEP: '深睡' };
  const palette = { AWAKE: '#d9b27b', REM: '#b5a6dc', LIGHT: '#8171b4', DEEP: '#4e3e7e' };
  const total = Math.max(1, ['DEEP', 'LIGHT', 'REM', 'AWAKE'].reduce((sum, k) => sum + (sleep.summary[k] ?? 0), 0));
  return `<section class="panel sleep-strip">
    <div class="panel-heading">
      <div><h2>${state.selected === state.data.today ? '昨晚睡眠' : `${dateLabel(state.selected)} 睡眠`}</h2><p>${clock(sleep.start)} – ${clock(sleep.end)} · ${durationText(sleep.minutes)}${napMins ? ` · 小睡 ${napMins}分` : ''}</p></div>
      <button class="text-button" id="sleep-detail">详情 ${icon('arrow')}</button>
    </div>
    <div class="sleep-ratio-bar" aria-label="睡眠分期比例">
      ${['DEEP', 'LIGHT', 'REM', 'AWAKE'].map(key => {
        const mins = sleep.summary[key] ?? 0;
        if (!mins) return '';
        return `<i style="width:${(mins / total) * 100}%;background:${palette[key]}" title="${stageNames[key]} ${mins} 分钟"></i>`;
      }).join('')}
    </div>
    <div class="sleep-strip-legend">${['DEEP', 'LIGHT', 'REM', 'AWAKE'].map(key => `<span><i style="background:${palette[key]}"></i>${stageNames[key]} <strong>${valid(sleep.summary[key]) ? sleep.summary[key] : '—'}</strong> 分</span>`).join('')}</div>
    ${assessment.status !== 'none' ? `<div class="sleep-strip-recovery"><span class="status-pill status-${assessment.status}">${escape(assessment.label)}</span>${valid(day.spo2) ? `<span>血氧 ${valueText(day.spo2, 1)}%</span>` : ''}${valid(day.sleepTempDelta) ? `<span>温差 ${day.sleepTempDelta > 0 ? '+' : ''}${valueText(day.sleepTempDelta, 2)}°C</span>` : ''}</div>` : ''}
  </section>`;
}

function trendPanel(compact = false, allowedMetrics = Object.keys(metricInfo)) {
  if (!allowedMetrics.includes(state.metric)) state.metric = allowedMetrics[0];
  const info = metricInfo[state.metric];
  const days = periodDays();
  const measured = days.filter(day => valid(day[state.metric]));
  const completed = measured.filter(day => state.metric !== 'steps' || day.date < state.data.today);
  const mean = average(completed.map(day => day[state.metric]));
  return `<section class="panel trend-panel">
    <div class="panel-heading">
      <div><h2>${compact ? '近期趋势' : '长期趋势'}</h2></div>
      <span class="badge">近 ${state.range} 天</span>
    </div>
    <div class="metric-tabs" aria-label="趋势指标">${allowedMetrics.map(key => {
      const item = metricInfo[key];
      return `<button data-chart="${key}" class="${state.metric === key ? 'selected' : ''}">${icon(item.icon)}${key === 'hrv' ? 'HRV' : item.name}</button>`;
    }).join('')}</div>
    <div class="chart-summary"><span>平均${info.name}</span><strong>${state.metric === 'sleep' ? duration(mean === null ? null : Math.round(mean)) : `${valueText(mean, state.metric === 'hrv' ? 1 : 0)} <small>${info.unit}</small>`}</strong><small>${measured.length} 天有记录</small></div>
    <div class="chart-wrap">${trendChart(days, info)}</div>
  </section>`;
}

function trendChart(days, info, metric = state.metric) {
  const measured = days.flatMap((day, index) => valid(day[metric]) ? [{ ...day, index, value: day[metric] }] : []);
  const values = measured.map(day => day.value);
  if (!values.length) return '<div class="empty-state">这段时间还没有记录。</div>';
  const compact = chartWidth.matches;
  const W = compact ? 340 : 760, H = 222, left = 42, right = 20, top = 22, bottom = 35;
  const weight = metric === 'weight';
  const dense = measured.length > (compact ? 18 : 30);
  const averaged = dense && !weight;
  const max = weight ? Math.ceil((Math.max(...values) + .5) * 2) / 2 : Math.max(...values, metric === 'steps' ? state.data.preferences.stepsGoal : 0) * 1.16 || 1;
  const min = weight ? Math.floor((Math.min(...values) - .5) * 2) / 2 : metric === 'steps' || metric === 'sleep' ? 0 : Math.max(0, Math.min(...values) - (Math.max(...values) - Math.min(...values) || 5) * .7);
  const x = index => left + index * (W - left - right) / Math.max(1, days.length - 1);
  const y = value => top + (1 - (value - min) / (max - min)) * (H - top - bottom);
  const grid = [0, 1, 2, 3].map(index => {
    const value = min + (max - min) * index / 3;
    const label = metric === 'steps' ? `${Math.round(value / 1000)}k` : metric === 'sleep' ? `${Math.round(value / 60)}h` : weight ? value.toFixed(1) : Math.round(value);
    return `<line x1="${left}" x2="${W - right}" y1="${y(value)}" y2="${y(value)}" class="chart-gridline"/><text x="${left - 12}" y="${y(value) + 4}" text-anchor="end" class="chart-axis">${label}</text>`;
  }).join('');
  const segments = [];
  for (const point of measured) {
    const last = segments.at(-1);
    if (!last || (!weight && point.index !== last.at(-1).index + 1)) segments.push([point]);
    else last.push(point);
  }
  const lines = segments.map(segment => {
    const points = segment.map((day, index) => {
      const displayed = averaged ? average(segment.slice(Math.max(0, index - 3), index + 4).map(point => point.value)) : day.value;
      return [x(day.index), y(displayed)];
    });
    if (points.length === 1) {
      const [[cx, cy]] = points;
      return dense ? `<circle cx="${cx}" cy="${cy}" r="2.5" fill="var(--chart-color)"/>` : '';
    }
    const path = trendPath(points, weight || dense);
    const fill = weight ? '' : `<path d="${path} L${points.at(-1)[0]},${H - bottom} L${points[0][0]},${H - bottom} Z" fill="url(#chart-fill)"/>`;
    return `${fill}<path class="trend-line" d="${path}"/>`;
  }).join('');
  const divisions = Math.min(days.length - 1, compact ? 4 : 6);
  const labelIndices = Array.from({ length: divisions + 1 }, (_, index) => Math.round(index * (days.length - 1) / Math.max(1, divisions)));
  const labels = labelIndices.map(index => `<text x="${x(index)}" y="${H - 6}" text-anchor="middle" class="chart-axis">${Number(days[index].date.slice(5, 7))}/${Number(days[index].date.slice(8))}</text>`).join('');
  const dots = measured.map(day => {
    const label = `${day.date} · ${metric === 'sleep' ? durationText(day.value) : valueText(day.value, 2) + ' ' + info.unit}`;
    const selected = day.date === state.selected;
    return `<circle data-chart-date="${day.date}" data-reading="${label}" cx="${x(day.index)}" cy="${y(day.value)}" r="${dense ? 0 : selected ? 5 : 3.5}" class="trend-point"/>`;
  }).join('');
  return `<div class="trend-plot">
    ${averaged ? '<span class="trend-smoothing">7 日均线</span>' : ''}
    <output class="trend-reading" aria-hidden="true" hidden></output>
    <svg viewBox="0 0 ${W} ${H}" class="trend-chart ${info.color}" tabindex="0" role="slider" aria-label="${info.name}趋势图" aria-valuemin="1" aria-valuemax="${measured.length}" aria-valuenow="1">
      <defs><linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--chart-color)" stop-opacity=".17"/><stop offset="100%" stop-color="var(--chart-color)" stop-opacity="0"/></linearGradient></defs>
      ${grid}${lines}${dots}${labels}
      <g class="trend-cursor" visibility="hidden" pointer-events="none"><line y1="${top}" y2="${H - bottom}" class="chart-selection"/><circle r="4.5" class="trend-point"/></g>
    </svg>
  </div>`;
}

function bindTrendChart(chart) {
  const points = [...chart.querySelectorAll('[data-chart-date]')];
  if (!points.length) return;
  const reading = chart.parentElement.querySelector('.trend-reading');
  const cursor = chart.querySelector('.trend-cursor');
  const line = cursor.querySelector('line'), dot = cursor.querySelector('circle');
  let active = points.findIndex(point => point.dataset.chartDate === state.selected);
  if (active < 0) active = points.length - 1;

  const inspect = (index, visible = true) => {
    active = index;
    const point = points[index];
    const x = point.getAttribute('cx'), y = point.getAttribute('cy');
    chart.setAttribute('aria-valuenow', index + 1);
    chart.setAttribute('aria-valuetext', point.dataset.reading);
    reading.textContent = point.dataset.reading;
    reading.hidden = !visible;
    cursor.setAttribute('visibility', visible ? 'visible' : 'hidden');
    line.setAttribute('x1', x); line.setAttribute('x2', x);
    dot.setAttribute('cx', x); dot.setAttribute('cy', y);
  };
  const locate = event => {
    const transform = chart.getScreenCTM();
    if (!transform) return active;
    const { x } = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
    let nearest = 0;
    for (let index = 1; index < points.length; index++) {
      if (Math.abs(points[index].cx.baseVal.value - x) < Math.abs(points[nearest].cx.baseVal.value - x)) nearest = index;
    }
    return nearest;
  };
  const choose = index => {
    state.selected = points[index].dataset.chartDate;
    render();
    $('.trend-chart')?.focus({ preventScroll: true });
  };
  chart.onpointermove = event => inspect(locate(event));
  chart.onpointerleave = () => { if (!chart.matches(':focus-visible')) inspect(active, false); };
  chart.onclick = event => choose(locate(event));
  chart.onfocus = () => inspect(active);
  chart.onblur = () => inspect(active, false);
  chart.onkeydown = event => {
    const targets = { ArrowLeft: active - 1, ArrowDown: active - 1, ArrowRight: active + 1, ArrowUp: active + 1, Home: 0, End: points.length - 1 };
    if (Object.hasOwn(targets, event.key)) {
      event.preventDefault();
      inspect(Math.min(points.length - 1, Math.max(0, targets[event.key])));
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose(active);
    }
  };
  inspect(active, false);
}

function insightsPanel() {
  const days = periodDays();
  const signals = assistantSignals(state.data, days, state.selected);
  const recap = periodRecap(state.data, days);
  return `<aside class="panel insights-panel">
    <div class="panel-heading"><div><h2>近期状态</h2></div><span class="badge">${recap?.span ?? ''}</span></div>
    ${signals.map(item => `<div class="insight-item"><span class="insight-icon ${item.tone}">${icon(item.icon)}</span><div><h3>${escape(item.title)}</h3><p>${escape(item.body)}</p></div></div>`).join('')}
    ${recap ? `<div class="recap-bar"><span>${recap.label} · 锻炼 ${recap.workoutCount} 次${recap.gpsCount ? ` · ${recap.gpsCount} 条路线` : ''}</span><button class="text-button" data-open-share>存成手记 ${icon('arrow')}</button></div>` : ''}
  </aside>`;
}

function activityIntensityPanel() {
  const days = state.data.days;
  const azmGoal = state.data.preferences.azmWeeklyGoal ?? 150;
  const weekly = weeklyAzmProgress(days, state.selected, azmGoal);
  const day = selectedDay();
  const hasDayActivity = [day.distanceKm, day.totalCalories, day.activeCalories, day.azm].some(valid)
    || Boolean(day.hrZoneSeconds && Object.keys(day.hrZoneSeconds).length);
  if (!weekly && !hasDayActivity) return '';

  const zoneMeta = [
    ['LIGHT', '#c5d7b5', '轻度'],
    ['MODERATE', '#8aad74', '中等'],
    ['VIGOROUS', '#d39e68', '高强度'],
    ['PEAK', '#bf6c55', '峰值'],
  ];
  const zoneEntries = zoneMeta
    .map(([k, color, label]) => ({
      key: k, color, label,
      secs: day.hrZoneSeconds?.[k],
      bounds: day.hrZoneBounds?.[k],
    }))
    .filter(item => valid(item.secs) && item.secs > 0);
  const zoneTotal = zoneEntries.reduce((sum, item) => sum + item.secs, 0);

  return `<section class="intensity-grid" aria-label="有氧强度与全天活动">
    ${weekly ? `<article class="panel intensity-card">
      <div class="panel-heading">
        <div><h2>本周有氧活跃区间</h2><p>${dateLabel(weekly.weekStart)} – ${dateLabel(weekly.weekEnd)} · 目标 ${weekly.goal} 分钟</p></div>
        <span class="badge ${weekly.reached ? 'badge-good' : ''}">${weekly.reached ? '本周已达标' : `${weekly.percent}%`}</span>
      </div>
      <div class="intensity-hero">
        <strong>${valueText(weekly.total)}<small>分钟</small></strong>
        <div class="azm-breakdown">
          <span>燃脂 ${weekly.fatBurn}</span>
          <span>有氧 ${weekly.cardio}</span>
          <span>峰值 ${weekly.peak}</span>
        </div>
      </div>
      <div class="goal-bar"><i style="width:${weekly.percent}%"></i></div>
      <div class="azm-week-bars" aria-label="本周每日活跃区间分钟数">
        ${(() => {
          const max = Math.max(30, ...weekly.daily.map(d => d.azm ?? 0));
          return weekly.daily.map(d => {
            const h = valid(d.azm) ? Math.max(4, Math.round((d.azm / max) * 44)) : 2;
            return `<div class="azm-bar-col ${d.date === state.selected ? 'selected' : ''}" title="${d.date}：${valid(d.azm) ? d.azm + ' 分钟' : '无记录'}"><span class="azm-bar-val">${valid(d.azm) && d.azm > 0 ? d.azm : ''}</span><i style="height:${h}px;opacity:${valid(d.azm) ? 1 : .2}"></i><em>${weekDay(d.date)}</em></div>`;
          }).join('');
        })()}
      </div>
    </article>` : ''}
    ${hasDayActivity ? `<article class="panel intensity-card">
      <div class="panel-heading">
        <div><h2>${dateLabel(state.selected)} 全天活动</h2><p>包含日常步行与锻炼在内的全天汇总</p></div>
      </div>
      <div class="day-activity-stats">
        <div><span>全天距离</span><strong>${valid(day.distanceKm) ? valueText(day.distanceKm, 2) : '—'}<small>km</small></strong></div>
        <div><span>活动消耗</span><strong>${valid(day.activeCalories) ? valueText(day.activeCalories) : '—'}<small>kcal</small></strong></div>
        <div><span>总消耗</span><strong>${valid(day.totalCalories) ? valueText(day.totalCalories) : '—'}<small>kcal</small></strong></div>
        <div><span>中高强度</span><strong>${valid(day.activeMinutesMvpa) ? valueText(day.activeMinutesMvpa) : '—'}<small>分钟</small></strong></div>
      </div>
      ${zoneTotal ? `<div class="hr-zone-summary">
        <div class="workout-zone-bar" aria-label="全天心率区间">${zoneEntries.map(z => `<i style="width:${(z.secs / zoneTotal) * 100}%;background:${z.color}" title="${z.label} ${valueText(z.secs / 60, 0)} 分钟"></i>`).join('')}</div>
        <div class="hr-zone-legend">${zoneEntries.map(z => `<span><i style="background:${z.color}"></i>${z.label} <strong>${valueText(z.secs / 60, 0)}分</strong>${z.bounds ? `<small>${z.bounds[0]}–${z.bounds[1]}</small>` : ''}</span>`).join('')}</div>
      </div>` : ''}
    </article>` : ''}
  </section>`;
}

function activityPage() {
  const periodRecords = rangeRecords(state.data.workouts);
  const types = [...new Set(periodRecords.map(record => record.type))];
  const records = periodRecords.filter(record =>
    (state.workoutType === 'all' || record.type === state.workoutType)
    && (!state.workoutOnlyDay || record.date === state.selected)
    && (!state.workoutOnlyGps || record.hasGps === true || hasCachedRoute(record.id))
  );
  const activeTotal = sumPresent(records.map(record => record.activeSeconds));
  const distanceTotal = sumPresent(records.map(record => record.distanceKm));
  const caloriesTotal = sumPresent(records.map(record => record.calories));
  const gpsTotal = records.filter(record => record.hasGps === true || hasCachedRoute(record.id)).length;

  return `${activityIntensityPanel()}<section class="panel workouts-panel">
    <div class="workout-totals">
      <div><span>运动次数</span><strong>${records.length}<small>次</small></strong></div>
      <div><span>运动时长</span><strong>${activeTotal === null ? '—' : valueText(activeTotal / 60, 1)}<small>分钟</small></strong></div>
      <div><span>总距离</span><strong>${valueText(distanceTotal, 2)}<small>km</small></strong></div>
      <div><span>消耗热量</span><strong>${valueText(caloriesTotal)}<small>kcal</small></strong></div>
      <div><span>GPS 路线</span><strong>${gpsTotal}<small>条</small></strong></div>
    </div>
    <div class="workout-filters">
      <label>类型<select id="workout-type" aria-label="筛选锻炼类型"><option value="all">全部类型</option>${types.map(type => `<option value="${escape(type)}" ${type === state.workoutType ? 'selected' : ''}>${escape(workoutTypeLabel(type, periodRecords))}</option>`).join('')}</select></label>
      <button class="filter-toggle ${state.workoutOnlyGps ? 'selected' : ''}" id="workout-gps-only" aria-pressed="${state.workoutOnlyGps}">${icon('pin')} 仅看路线</button>
      <button class="filter-toggle ${state.workoutOnlyDay ? 'selected' : ''}" id="workout-day-only" aria-pressed="${state.workoutOnlyDay}">仅看 ${dateLabel(state.selected)}</button>
      <div class="layout-switch" role="group" aria-label="显示方式">
        <button data-workout-layout="cards" class="${state.workoutLayout === 'cards' ? 'selected' : ''}" aria-pressed="${state.workoutLayout === 'cards'}">卡片</button>
        <button data-workout-layout="table" class="${state.workoutLayout === 'table' ? 'selected' : ''}" aria-pressed="${state.workoutLayout === 'table'}">列表</button>
      </div>
    </div>
    ${records.length
      ? (state.workoutLayout === 'cards' ? workoutCards(records) : workoutTable(records))
      : '<div class="empty-state">这段时间没有这类锻炼记录。</div>'}
  </section>`;
}

function zoneMiniBar(zones) {
  const keys = [['lightTime', '#c5d7b5', '轻度'], ['moderateTime', '#8aad74', '中等'], ['vigorousTime', '#d39e68', '高强度'], ['peakTime', '#bf6c55', '峰值']];
  const entries = keys.map(([k, color, label]) => [k, color, label, zones?.[k]]).filter(([, , , v]) => valid(v) && v > 0);
  const total = entries.reduce((sum, [, , , v]) => sum + v, 0);
  if (!total) return '';
  return `<div class="workout-zone-bar" aria-label="心率区间分布">${entries.map(([, color, label, v]) => `<i style="width:${(v / total) * 100}%;background:${color}" title="${label} ${valueText(v / 60, 1)} 分钟"></i>`).join('')}</div>`;
}

function workoutCards(records) {
  return `<div class="workout-cards">${records.map(record => {
    const { title, category } = workoutDisplay(record);
    const hasRoute = record.hasGps === true || hasCachedRoute(record.id);
    const metrics = [];
    if (valid(record.distanceKm) && record.distanceKm > 0) metrics.push(['距离', `${valueText(record.distanceKm, 2)} <small>km</small>`]);
    metrics.push(['时长', secondsText(record.activeSeconds ?? record.elapsedSeconds)]);
    if (valid(record.averagePaceSecondsPerKm) && record.averagePaceSecondsPerKm > 0) metrics.push(['配速', paceHTML(record.averagePaceSecondsPerKm)]);
    if (valid(record.averageHeartRate)) metrics.push(['心率', `${valueText(record.averageHeartRate)} <small>次/分</small>`]);
    if (valid(record.calories)) metrics.push(['热量', `${valueText(record.calories)} <small>kcal</small>`]);
    return `<button class="workout-card" data-workout="${record.id}" aria-label="查看${escape(title)}详情">
      <div class="workout-card-top">
        <div class="workout-card-heading">
          <strong class="workout-title">${escape(title)}</strong>
          ${category ? `<span class="workout-cat">${escape(category)}</span>` : ''}
          ${hasRoute ? `<span class="gps-session-badge">${icon('pin')} 路线</span>` : ''}
        </div>
        <span class="workout-time">${dateLabel(record.date)} · ${clock(record.start)}–${clock(record.end)}</span>
      </div>
      <div class="workout-card-metrics">${metrics.slice(0, 4).map(([label, val]) => `<div><span>${label}</span><strong>${val}</strong></div>`).join('')}</div>
      ${zoneMiniBar(record.heartRateZones)}
      ${record.notes ? `<p class="workout-card-note">${escape(record.notes)}</p>` : ''}
    </button>`;
  }).join('')}</div>`;
}

function workoutTable(records) {
  return `<div class="table-scroll"><table class="workout-table"><thead><tr><th>时间</th><th>锻炼</th><th>有效时长</th><th>距离</th><th>平均配速</th><th>热量</th><th>平均心率</th><th></th></tr></thead><tbody>${records.map(record => {
    const { title, category } = workoutDisplay(record);
    const hasRoute = record.hasGps === true || hasCachedRoute(record.id);
    return `<tr><td>${dateLabel(record.date)}<small class="cell-secondary">${clock(record.start)}</small></td><td><strong class="workout-title">${escape(title)}</strong>${category ? `<small class="cell-secondary">${escape(category)}</small>` : ''}${hasRoute ? '<span class="gps-session-badge">路线</span>' : ''}</td><td>${secondsText(record.activeSeconds ?? record.elapsedSeconds)}</td><td>${valueText(record.distanceKm, 2)} <small>km</small></td><td>${paceHTML(record.averagePaceSecondsPerKm)}</td><td>${valueText(record.calories)} <small>kcal</small></td><td>${valueText(record.averageHeartRate)} <small>次/分</small></td><td><button class="text-button" data-workout="${record.id}" aria-label="查看${escape(title)}详情">详情 ${icon('arrow')}</button></td></tr>`;
  }).join('')}</tbody></table></div>`;
}

function recoveryVitalsPanel(day, baselines) {
  const hasVitals = [day.sleepTempDelta, day.respiratoryRate, day.spo2].some(valid);
  const assessment = recoveryAssessment(day, baselines);
  if (!hasVitals && assessment.status === 'none') return '';
  const tempText = valid(day.sleepTempDelta) ? `${day.sleepTempDelta > 0 ? '+' : ''}${valueText(day.sleepTempDelta, 2)}` : '—';
  const rrDiff = valid(day.respiratoryRate) && valid(baselines.respiratoryRate) ? day.respiratoryRate - baselines.respiratoryRate : null;
  return `<section class="panel vitals-panel" aria-label="夜间生理与恢复基线">
    <div class="panel-heading">
      <div>
        <h2>夜间生理与恢复基线</h2>
        <p>${escape(assessment.summary || '基于最近 30 天个人基线对照，仅作日常参考。')}</p>
      </div>
      <span class="status-pill status-${assessment.status}">${escape(assessment.label)}</span>
    </div>
    ${hasVitals ? `<div class="vitals-grid">
      <div class="vital-item">
        <span>皮肤温差</span>
        <strong>${tempText}<small>°C</small></strong>
        <p>${valid(day.sleepTemp) && valid(day.sleepTempBaseline) ? `夜间 ${valueText(day.sleepTemp, 1)}°C · 基线 ${valueText(day.sleepTempBaseline, 1)}°C` : '相对 30 天基线'}</p>
      </div>
      <div class="vital-item">
        <span>呼吸频率</span>
        <strong>${valueText(day.respiratoryRate, 1)}<small>次/分</small></strong>
        <p>${rrDiff !== null ? (Math.abs(rrDiff) < 0.3 ? '与平时持平' : `较平时 ${rrDiff > 0 ? '+' : ''}${valueText(rrDiff, 1)}`) : '夜间睡眠均速'}</p>
      </div>
      <div class="vital-item">
        <span>夜间血氧 SpO2</span>
        <strong>${valueText(day.spo2, 1)}<small>%</small></strong>
        <p>${valid(day.spo2Min) && valid(day.spo2Max) ? `范围 ${valueText(day.spo2Min, 1)}% – ${valueText(day.spo2Max, 0)}%` : '夜间血氧均值'}</p>
      </div>
    </div>` : ''}
    ${assessment.flags.length ? `<div class="vital-flags">${assessment.flags.map(flag => `<span class="vital-flag ${flag.tone}">${escape(flag.text)}</span>`).join('')}</div>` : ''}
  </section>`;
}

function tagInsightsPanel() {
  const items = tagCorrelations(state.data);
  if (!items.length) return '';
  return `<section class="panel tag-insights-panel" aria-label="生活标签与生理关联">
    <div class="panel-heading">
      <div><h2>生活标签与生理对照</h2><p>对比带标签日期与其余日期的均值差异（仅展示至少 2 天记录的标签）</p></div>
    </div>
    <div class="tag-insights-grid">
      ${items.map(item => `<div class="tag-insight-item">
        <div class="tag-insight-head"><span>${item.icon} ${escape(item.label)}</span><small>${item.count} 天</small></div>
        <p>${escape(item.summary)}</p>
      </div>`).join('')}
    </div>
  </section>`;
}

function sleepPage() {
  const day = selectedDay();
  const baselines = computeBaselines(state.data.days, state.selected, state.data.today);
  const sleepDiff = valid(day.sleep) && valid(baselines.sleep) ? Math.round(day.sleep - baselines.sleep) : null;
  const rhrDiff = valid(day.rhr) && valid(baselines.rhr) ? Math.round(day.rhr - baselines.rhr) : null;
  const hrvDiff = valid(day.hrv) && valid(baselines.hrv) ? Math.round(day.hrv - baselines.hrv) : null;
  return `
    <section class="recovery-strip">
      <article class="panel recovery-stat purple"><span>${icon('moon')} 主睡眠</span><strong>${duration(day.sleep)}</strong><p>${sleepDiff !== null && Math.abs(sleepDiff) >= 10 ? `比平时${sleepDiff > 0 ? '多' : '少'} ${Math.abs(sleepDiff)} 分钟` : valid(day.sleep) ? `目标 ${durationText(state.data.preferences.sleepGoal)}` : '当天无记录'}</p></article>
      <article class="panel recovery-stat orange"><span>${icon('heart')} 静息心率</span><strong>${valueText(day.rhr)}<small>次/分</small></strong><p>${rhrDiff !== null ? (Math.abs(rhrDiff) <= 1 ? '与平时持平' : `比平时${rhrDiff > 0 ? '高' : '低'} ${Math.abs(rhrDiff)}`) : '—'}</p></article>
      <article class="panel recovery-stat blue"><span>${icon('pulse')} 心率变异性</span><strong>${valueText(day.hrv, 1)}<small>毫秒</small></strong><p>${hrvDiff !== null ? (Math.abs(hrvDiff) <= 2 ? '与平时持平' : `比平时${hrvDiff > 0 ? '高' : '低'} ${Math.abs(hrvDiff)} ms`) : '—'}</p></article>
    </section>
    ${recoveryVitalsPanel(day, baselines)}
    <div class="sleep-layout">${sleepPanel()}${stageDetail()}</div>
    ${trendPanel(false, ['sleep', 'rhr', 'hrv'])}
    ${tagInsightsPanel()}
    ${sleepHistory()}
  `;
}

function sleepPanel() {
  const sleep = mainSleep();
  const naps = state.data.sleep.filter(session => session.date === state.selected && session.nap);
  if (!sleep) return `<section class="panel sleep-panel"><div class="panel-heading"><h2>睡眠分期</h2></div><div class="empty-state">这一天没有主睡眠记录。</div></section>`;
  const stageNames = { AWAKE: '清醒', REM: '快速眼动', LIGHT: '浅睡', DEEP: '深睡' };
  const palette = { AWAKE: '#d9b27b', REM: '#b5a6dc', LIGHT: '#8171b4', DEEP: '#4e3e7e' };
  const start = Date.parse(sleep.start), end = Date.parse(sleep.end), span = Math.max(1, end - start);
  const left = 12, width = innerWidth < 760 ? 308 : 648;
  const levels = { AWAKE: 20, REM: 47, LIGHT: 74, DEEP: 101 };
  const stages = sleep.stages.filter(stage => levels[stage.type] !== undefined);
  const napMins = naps.reduce((sum, nap) => sum + (nap.minutes ?? 0), 0);
  return `<section class="panel sleep-panel">
    <div class="panel-heading"><div><h2>睡眠分期</h2><p>${clock(sleep.start)} 入睡 · ${clock(sleep.end)} 醒来</p></div>${napMins ? `<span class="badge">另小睡 ${napMins} 分钟</span>` : ''}</div>
    <div class="sleep-chart"><svg viewBox="0 0 ${width + 32} 146" aria-label="睡眠分期时间线">${Object.entries(levels).map(([, level]) => `<line x1="${left}" x2="${left + width}" y1="${level + 8}" y2="${level + 8}" class="sleep-gridline"/>`).join('')}${stages.map((stage, index) => {
      const x = left + (Date.parse(stage.start) - start) / span * width, w = (Date.parse(stage.end) - Date.parse(stage.start)) / span * width;
      const previous = stages[index - 1];
      return `${previous ? `<line x1="${x}" x2="${x}" y1="${levels[previous.type] + 8}" y2="${levels[stage.type] + 8}" stroke="#d5ccea" stroke-width="1.5"/>` : ''}<rect x="${x}" y="${levels[stage.type]}" width="${Math.max(.5, w)}" height="16" rx="3" fill="${palette[stage.type]}"><title>${stageNames[stage.type]} ${clock(stage.start)}–${clock(stage.end)}</title></rect>`;
    }).join('')}${sleep.shortAwakenings.map(segment => `<line x1="${left + (Date.parse(segment.start) - start) / span * width}" x2="${left + (Date.parse(segment.end) - start) / span * width}" y1="7" y2="7" stroke="#d9b27b" stroke-width="3"><title>短暂清醒 ${clock(segment.start)}–${clock(segment.end)}</title></line>`).join('')}<text x="12" y="140" class="chart-axis">${clock(sleep.start)}</text><text x="${left + width / 2}" y="140" text-anchor="middle" class="chart-axis">${clock(new Date((start + end) / 2))}</text><text x="${left + width}" y="140" text-anchor="end" class="chart-axis">${clock(sleep.end)}</text></svg></div>
    <div class="stage-legend">${Object.entries(stageNames).map(([key, name]) => `<div><span><i style="background:${palette[key]}"></i>${name}</span><strong>${valid(sleep.summary[key]) ? sleep.summary[key] : '—'}<small>分</small></strong></div>`).join('')}</div>
  </section>`;
}

function stageDetail() {
  const sleep = mainSleep();
  const day = selectedDay();
  const clues = sleepContextClues(state.data, state.selected);
  return `<aside class="panel stage-detail">
    <div class="panel-heading"><div><h2>这一晚与生活线索</h2></div><button class="text-button" data-note-date="${state.selected}">${icon('plus')} 补充标签</button></div>
    ${sleep ? `<dl>
      <div><dt>在床时长</dt><dd>${durationText(sleep.inBed)}</dd></div>
      <div><dt>实际睡眠</dt><dd>${durationText(sleep.minutes)}</dd></div>
      <div><dt>清醒时间</dt><dd>${valueText(sleep.awake)} 分钟</dd></div>
      <div><dt>短暂清醒</dt><dd>${sleep.shortAwakenings.length} 次</dd></div>
      <div><dt>睡眠目标</dt><dd>${durationText(state.data.preferences.sleepGoal)}</dd></div>
      ${valid(day.spo2) ? `<div><dt>夜间血氧</dt><dd>${valueText(day.spo2, 1)}%</dd></div>` : ''}
      ${valid(day.respiratoryRate) ? `<div><dt>呼吸频率</dt><dd>${valueText(day.respiratoryRate, 1)} 次/分</dd></div>` : ''}
      ${valid(day.sleepTempDelta) ? `<div><dt>皮肤温差</dt><dd>${day.sleepTempDelta > 0 ? '+' : ''}${valueText(day.sleepTempDelta, 2)}°C</dd></div>` : ''}
    </dl>` : '<div class="empty-state">暂无睡眠详情</div>'}
    <div class="sleep-clues">
      <h3>前后关联</h3>
      ${clues.length ? `<div class="clue-chips">${clues.map(clue => `<span class="clue-chip ${clue.kind}">${escape(clue.text)}</span>`).join('')}</div>` : '<p class="quiet-empty">前一天暂无运动或生活标记</p>'}
    </div>
  </aside>`;
}

function sleepHistory() {
  const rows = rangeRecords(state.data.sleep).sort((a, b) => b.end.localeCompare(a.end));
  if (!rows.length) return '';
  return `<section class="panel records-panel"><div class="panel-heading"><div><h2>近期睡眠</h2></div></div><div class="table-scroll"><table><thead><tr><th>日期</th><th>类型</th><th>入睡</th><th>醒来</th><th>实际睡眠</th></tr></thead><tbody>${rows.map(sleep => `<tr class="${sleep.date === state.selected ? 'selected-row' : ''}"><td><button class="table-date" data-date="${sleep.date}">${dateLabel(sleep.date)}</button></td><td><span class="sleep-type ${sleep.main ? '' : 'nap'}">${sleep.main ? '主睡眠' : sleep.nap ? '小睡' : '睡眠'}</span></td><td>${dateLabel(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore' }).format(new Date(sleep.start)))} ${clock(sleep.start)}</td><td>${clock(sleep.end)}</td><td>${durationText(sleep.minutes)}</td></tr>`).join('')}</tbody></table></div></section>`;
}

function bodyPage() {
  const records = rangeRecords(state.data.weights);
  const latest = state.data.weights.filter(record => record.date <= state.selected).at(-1) ?? state.data.weights.at(-1);
  const first = records[0], last = records.at(-1);
  const change = first && last && first.id !== last.id ? last.kg - first.kg : null;
  const byDate = dailyWeights(records);
  const chartDays = periodDays().map(day => ({ date: day.date, weight: byDate.get(day.date) ?? null }));
  const info = { name: '体重', unit: 'kg', color: 'green' };
  const milestones = bodyMilestones(state.data.weights, records, state.data.preferences.weightGoal);
  const bmi = latest ? computeBmi(latest.kg, state.data.latestHeightCm) : null;

  return `
    <section class="body-summary ${bmi ? 'has-bmi' : ''}">
      <article class="panel body-stat"><span>${icon('scale')} 最新体重</span><strong>${latest ? valueText(latest.kg, 2) : '—'}<small>kg</small></strong><p>${latest ? `${dateLabel(latest.date)} ${clock(latest.at)}` : '还没有体重记录'}</p></article>
      <article class="panel body-stat"><span>${icon('chart')} 近 ${state.range} 天变化</span><strong>${change === null ? '—' : (change > 0 ? '+' : '') + valueText(change, 2)}<small>kg</small></strong><p>${first && last && first.id !== last.id ? `${dateLabel(first.date)} → ${dateLabel(last.date)}` : '需要至少两次称重'}</p></article>
      <article class="panel body-stat"><span>${icon('note')} 记录次数</span><strong>${records.length}<small>次</small></strong><p>${new Set(records.map(record => record.date)).size} 天有称重</p></article>
      ${bmi ? `<article class="panel body-stat"><span>${icon('info')} 当前 BMI</span><strong>${valueText(bmi.bmi, 1)}<small>${bmi.category}</small></strong><p>按身高 ${valueText(state.data.latestHeightCm, 1)} cm 估算</p></article>` : ''}
    </section>
    <div class="body-layout">
      <section class="panel body-trend">
        <div class="panel-heading"><div><h2>体重趋势</h2></div><span class="badge">近 ${state.range} 天</span></div>
        <div class="chart-wrap">${trendChart(chartDays, info, 'weight')}</div>
      </section>
      <aside class="panel body-context">
        <div class="panel-heading"><div><h2>阶段里程碑</h2></div><button class="text-button" data-settings>${milestones.goal ? '调整目标' : '设定目标体重'}</button></div>
        ${milestones.empty ? '<div class="empty-state">同步称重记录后，这里会呈现你的阶段进展。</div>' : `
          ${milestones.goal ? `<div class="goal-box">
            <div class="goal-box-head"><span>目标 ${valueText(milestones.goal.target, 1)} kg</span><strong>${milestones.goal.reached ? '已达成' : `还差 ${valueText(Math.abs(milestones.goal.remaining), 1)} kg`}</strong></div>
            <div class="goal-bar"><i style="width:${milestones.goal.progress}%"></i></div>
          </div>` : ''}
          <div class="milestone-list">${milestones.items.map(item => `<div class="milestone-item"><span>${escape(item.label)}</span><strong>${escape(item.value)}</strong><small>${escape(item.detail)}</small></div>`).join('')}</div>
        `}
      </aside>
    </div>
    <section class="panel records-panel body-records">
      <div class="panel-heading"><div><h2>体重测量记录</h2></div><span class="badge">${records.length} 条</span></div>
      ${records.length ? `<div class="table-scroll"><table><thead><tr><th>日期</th><th>时间</th><th>体重</th><th>备注</th></tr></thead><tbody>${[...records].reverse().map(record => `<tr class="${record.date === state.selected ? 'selected-row' : ''}"><td><button class="table-date" data-date="${record.date}">${dateLabel(record.date)}</button></td><td>${clock(record.at)}</td><td class="weight-value">${valueText(record.kg, 2)} <small>kg</small></td><td class="record-note">${escape(record.notes || '—')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty-state">这段时间没有体重记录。</div>'}
    </section>
    <div class="overview-grid body-trends-row">${trendPanel(false)}${insightsPanel()}</div>
    ${collapsibleDailyTable()}
  `;
}

function overviewQuickDays() {
  const latest = state.data.days.at(-1)?.date ?? state.data.today;
  const byDate = new Map(state.data.days.map(day => [day.date, day]));
  const latestWindowStart = shiftDate(latest, -6);
  let start = latestWindowStart;
  if (state.selected < latestWindowStart) {
    start = shiftDate(state.selected, -3);
  } else if (state.selected > latest) {
    start = shiftDate(state.selected, -6);
  }
  return Array.from({ length: 7 }, (_, i) => {
    const date = shiftDate(start, i);
    return byDate.get(date) ?? { date };
  });
}

function annualHeatmapPanel() {
  const grid = buildHeatmapGrid(state.data, state.heatmapMetric, state.heatmapScope);
  const years = availableHeatmapYears(state.data);
  const { info } = grid;
  const cellSize = 11, gap = 2.5, step = cellSize + gap;
  const leftPad = 22, topPad = 18;
  const width = leftPad + grid.weeks.length * step + 4;
  const height = topPad + 7 * step + 2;

  const latest = state.data.days.at(-1)?.date ?? state.data.today;
  const isPastDay = state.selected !== latest;
  const quickDays = overviewQuickDays();
  const selectedCell = grid.weeks.flat().find(cell => cell.inRange && cell.date === state.selected);
  const selectedReading = `${state.selected} 周${weekDay(state.selected)} · ${selectedCell?.value !== null && selectedCell?.value !== undefined ? info.formatValue(selectedCell.value) : '无记录'}`;

  const monthTexts = grid.months.map(m =>
    `<text x="${leftPad + m.weekIndex * step}" y="12" class="heatmap-axis">${m.label}</text>`
  ).join('');
  const dayTexts = [[0, '一'], [2, '三'], [4, '五']].map(([row, label]) =>
    `<text x="${leftPad - 7}" y="${topPad + row * step + cellSize - 2}" text-anchor="end" class="heatmap-axis">${label}</text>`
  ).join('');
  const cells = grid.weeks.map((week, col) =>
    week.map((cell, row) => {
      if (!cell.inRange) return '';
      const fill = info.palette[cell.level] ?? info.palette[0];
      const reading = `${cell.date} 周${weekDay(cell.date)} · ${cell.value !== null ? info.formatValue(cell.value) : '无记录'}`;
      const cls = `heatmap-cell${cell.date === state.selected ? ' selected' : ''}${cell.isToday ? ' today' : ''}`;
      return `<rect class="${cls}" x="${leftPad + col * step}" y="${topPad + row * step}" width="${cellSize}" height="${cellSize}" rx="2.5" fill="${fill}" data-heatmap-date="${cell.date}" data-heatmap-reading="${escape(reading)}" data-level="${cell.level}" tabindex="0" role="button" aria-label="${escape(reading)}"><title>${escape(reading)}</title></rect>`;
    }).join('')
  ).join('');

  const { stats } = grid;
  const isAvgHero = grid.metric === 'sleep';
  const heroTotal = info.formatTotal(stats.total);
  const heroVal = isAvgHero
    ? (valid(stats.average) ? valueText(stats.average / 60, 1) : '—')
    : heroTotal.number;
  const heroUnit = isAvgHero ? '小时' : heroTotal.unit;

  return `<section class="panel heatmap-panel ${info.color}" aria-label="年度热力图">
    <div class="heatmap-top">
      <div class="heatmap-tabs" role="group" aria-label="热力图指标">
        ${HEATMAP_METRIC_KEYS.map(key => {
          const item = HEATMAP_METRICS[key];
          const active = grid.metric === key;
          return `<button type="button" data-heatmap-metric="${key}" class="${active ? 'selected' : ''}" aria-pressed="${active}">${item.shortName}</button>`;
        }).join('')}
      </div>
      <div class="heatmap-controls">
        <select class="heatmap-scope-select" data-heatmap-scope aria-label="热力图年份">
          <option value="rolling" ${grid.scope === 'rolling' ? 'selected' : ''}>近一年</option>
          ${years.map(year => `<option value="${year}" ${grid.scope === String(year) ? 'selected' : ''}>${year} 年</option>`).join('')}
        </select>
        <button type="button" class="text-button heatmap-share-btn" data-share-heatmap aria-label="分享热力图">${icon('share')} 分享</button>
      </div>
    </div>
    <div class="heatmap-body">
      <div class="heatmap-scroll">
        <svg class="heatmap-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(grid.scopeLabel)}${escape(info.name)}年度热力图">
          ${monthTexts}${dayTexts}${cells}
        </svg>
      </div>
      <aside class="heatmap-aside" aria-label="年度统计摘要">
        <div class="heatmap-aside-hero">
          <span>${escape(grid.scopeLabel)} · ${isAvgHero ? '日均' : info.totalLabel}</span>
          <strong>${escape(heroVal)}<small>${escape(heroUnit)}</small></strong>
        </div>
        <div class="heatmap-aside-grid">
          <div><span>日均</span><strong>${valid(stats.average) ? escape(info.formatAvg(stats.average)) : '—'}</strong></div>
          <div><span>记录天数</span><strong>${stats.recordedDays} 天</strong></div>
          <div><span>最长连续</span><strong>${stats.longestStreak} 天</strong></div>
          <div><span>单日最高</span><strong title="${escape(stats.maxDayLabel)}">${stats.maxDay ? escape(info.formatValue(stats.maxDay.value)) : '—'}</strong></div>
        </div>
      </aside>
    </div>
    <div class="heatmap-footer">
      <output class="heatmap-reading" data-default-reading="${escape(selectedReading)}" aria-live="polite">${escape(selectedReading)}</output>
      <div class="heatmap-legend" aria-label="颜色深浅图例">
        <span>低</span>
        ${info.palette.map((color, idx) => `<i style="background:${color}" title="等级 ${idx}"></i>`).join('')}
        <span>高</span>
      </div>
    </div>
    <div class="heatmap-day-strip">
      <div class="day-strip" aria-label="选择日期">
        ${quickDays.map(day => `<button data-date="${day.date}" class="day-pill ${state.selected === day.date ? 'selected' : ''}"><span>${weekDay(day.date)}</span><strong>${Number(day.date.slice(-2))}</strong><i class="${valid(day.steps) || valid(day.sleep) ? 'has-data' : ''}"></i>${state.selected === day.date && day.date === state.data.today ? '<em>今天</em>' : ''}</button>`).join('')}
        ${isPastDay ? `<button type="button" class="text-button date-reset" id="latest-day">回到最新 ${icon('arrow')}</button>` : ''}
      </div>
    </div>
  </section>`;
}

function bindHeatmap(panel) {
  const readout = panel.querySelector('.heatmap-reading');
  const defaultText = readout?.dataset.defaultReading ?? '';
  const show = cell => {
    if (readout && cell?.dataset.heatmapReading) readout.textContent = cell.dataset.heatmapReading;
  };
  panel.querySelectorAll('[data-heatmap-date]').forEach(cell => {
    cell.addEventListener('pointerenter', () => show(cell));
    cell.addEventListener('focus', () => show(cell));
    cell.addEventListener('click', () => {
      state.selected = cell.dataset.heatmapDate;
      render();
    });
    cell.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        state.selected = cell.dataset.heatmapDate;
        render();
      }
    });
  });
  panel.querySelector('.heatmap-svg')?.addEventListener('pointerleave', () => {
    if (readout) readout.textContent = defaultText;
  });
}

function collapsibleDailyTable() {
  const rows = periodDays().filter(day => state.data.days.some(item => item.date === day.date)).reverse();
  if (!rows.length) return '';
  return `<details class="panel daily-details">
    <summary><span>每日完整数据（${rows.length} 天）</span><small>展开查看</small></summary>
    <div class="table-scroll"><table><thead><tr><th>日期</th><th>步数</th><th>全天距离</th><th>活跃区间</th><th>总消耗</th><th>主睡眠</th><th>静息心率</th><th>HRV</th><th>皮肤温差</th><th>呼吸率</th><th>血氧</th></tr></thead><tbody>${rows.map(day => `<tr data-date="${day.date}" class="${state.selected === day.date ? 'selected-row' : ''}"><td><button class="table-date" data-date="${day.date}">${dateLabel(day.date)}${day.date === state.data.today ? '<span class="table-today">今天</span>' : ''}</button></td><td>${valueText(day.steps)} <small>步</small></td><td>${valueText(day.distanceKm, 2)} <small>km</small></td><td>${valueText(day.azm)} <small>分</small></td><td>${valueText(day.totalCalories)} <small>kcal</small></td><td>${durationText(day.sleep)}</td><td>${valueText(day.rhr)} <small>次/分</small></td><td>${valueText(day.hrv, 1)} <small>ms</small></td><td>${valid(day.sleepTempDelta) ? `${day.sleepTempDelta > 0 ? '+' : ''}${valueText(day.sleepTempDelta, 2)}°C` : '—'}</td><td>${valueText(day.respiratoryRate, 1)}</td><td>${valid(day.spo2) ? `${valueText(day.spo2, 1)}%` : '—'}</td></tr>`).join('')}</tbody></table></div>
  </details>`;
}

const sourceBadge = record => `<span class="source-badge ${record.source.method === 'MANUAL' || record.source.method === 'MANUALLY_ENTERED' ? 'manual' : ''}">${escape(record.source.label)}</span>`;

function openWorkout(id) {
  disposeRouteMap();
  const record = state.data.workouts.find(item => item.id === id);
  if (!record) return;
  const dialog = $('#workout-dialog');
  dialog.dataset.workoutId = id;
  dialog.classList.remove('route-expanded');
  const { title, category } = workoutDisplay(record);
  const zoneLabels = { lightTime: '轻度', moderateTime: '中等', vigorousTime: '高强度', peakTime: '峰值' };
  const zones = Object.keys(zoneLabels).filter(key => valid(record.heartRateZones[key])).map(key => [key, record.heartRateZones[key]]);
  dialog.innerHTML = `<div class="dialog-heading"><div><h2 id="workout-title">${escape(title)}</h2>${category ? `<span class="dialog-sub">${escape(category)}</span>` : ''}</div><button type="button" class="icon-button" data-close aria-label="关闭锻炼详情">${icon('close')}</button></div>
    <div class="workout-detail-date">${dateLabel(record.date)} ${clock(record.start)}–${clock(record.end)} ${sourceBadge(record)}</div>
    <dl class="workout-detail-metrics">
      <div><dt>距离</dt><dd>${valid(record.distanceKm) ? `${valueText(record.distanceKm, 2)} km` : '—'}</dd></div>
      <div><dt>有效时长</dt><dd>${secondsText(record.activeSeconds)}</dd></div>
      <div><dt>平均配速</dt><dd>${paceHTML(record.averagePaceSecondsPerKm)}</dd></div>
      <div><dt>平均心率</dt><dd>${valid(record.averageHeartRate) ? `${valueText(record.averageHeartRate)} 次/分` : '—'}</dd></div>
      <div><dt>消耗热量</dt><dd>${valid(record.calories) ? `${valueText(record.calories)} kcal` : '—'}</dd></div>
      <div><dt>步数</dt><dd>${valid(record.steps) ? `${valueText(record.steps)} 步` : '—'}</dd></div>
      <div><dt>活跃区间</dt><dd>${valid(record.activeZoneMinutes) ? `${valueText(record.activeZoneMinutes)} 分钟` : '—'}</dd></div>
      <div><dt>总时长</dt><dd>${secondsText(record.elapsedSeconds)}</dd></div>
    </dl>
    ${zones.length ? `<h3 class="zones-title">心率区间</h3><div class="workout-zones">${zones.map(([key, seconds]) => `<div><span>${zoneLabels[key] ?? escape(key)}</span><strong>${valueText(seconds / 60, 1)} <small>分</small></strong></div>`).join('')}</div>` : ''}
    ${record.notes ? `<h3 class="zones-title">备注</h3><p class="workout-detail-note">${escape(record.notes)}</p>` : ''}`;
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.showModal();

  const isSwim = record.type === 'SWIMMING' || state.swims.has(id) || state.data.cachedSwimIds.includes(id);
  if (isSwim) {
    const swimSection = document.createElement('section');
    swimSection.className = 'gps-section swim-section'; swimSection.id = 'swim-lengths';
    dialog.querySelector('.workout-detail-metrics').after(swimSection);
    const cachedSwim = state.swims.get(id);
    if (cachedSwim && cachedSwim.workoutUpdatedAt === record.updatedAt) {
      renderSwim(record, cachedSwim);
    } else {
      fetchSwim(record);
    }
  }

  const hasRoute = record.hasGps === true || hasCachedRoute(id);
  if (!hasRoute) return;

  const routeSection = document.createElement('section');
  routeSection.className = 'gps-section'; routeSection.id = 'gps-route';
  dialog.querySelector('.workout-detail-metrics').after(routeSection);
  const memCached = state.routes.get(id);
  if (memCached && memCached.workoutUpdatedAt === record.updatedAt) {
    if (memCached.points?.length) renderRoute(record, memCached);
    else routeSection.remove();
  } else {
    fetchRoute(record);
  }
}

const STROKE_NAMES = {
  FREESTYLE: '自由泳', BACKSTROKE: '仰泳', BREASTSTROKE: '蛙泳', BUTTERFLY: '蝶泳',
  MIXED: '混合泳', KICKBOARD: '打腿板', UNKNOWN: '未识别',
};

async function fetchSwim(record, refresh = false) {
  const section = $('#swim-lengths');
  if (!section) return;
  section.innerHTML = `<div class="gps-heading"><h3>游泳逐趟详情</h3></div><div class="gps-placeholder"><span class="loading-mark"></span><p>正在读取逐趟游泳记录…</p></div>`;
  try {
    const swim = await api(`/api/workouts/${record.id}/swim`, { method: 'POST', body: JSON.stringify({ refresh }) });
    state.swims.set(record.id, swim);
    if (swim.lengthCount > 0 && !state.data.cachedSwimIds.includes(record.id)) state.data.cachedSwimIds.push(record.id);
    if ($('#workout-dialog').open && $('#workout-dialog').dataset.workoutId === record.id) renderSwim(record, swim);
  } catch (error) {
    if (!$('#workout-dialog').open || $('#workout-dialog').dataset.workoutId !== record.id) return;
    section.innerHTML = `<div class="gps-heading"><h3>游泳逐趟详情</h3></div><div class="gps-placeholder"><p>${escape(error.message)}</p><button class="button secondary" id="swim-retry">重试</button></div>`;
    $('#swim-retry').onclick = () => fetchSwim(record, true);
  }
}

function renderSwim(record, swim) {
  const section = $('#swim-lengths');
  if (!section) return;
  if (!swim.lengthCount) {
    section.innerHTML = `<div class="gps-heading"><h3>游泳逐趟详情</h3><button class="text-button" id="refresh-swim">${icon('refresh')} 更新</button></div><div class="gps-placeholder"><p>这次游泳暂未记录逐趟明细。</p></div>`;
    $('#refresh-swim').onclick = () => fetchSwim(record, true);
    return;
  }
  const strokeSummary = Object.entries(swim.strokeTypes ?? {})
    .map(([type, count]) => `${STROKE_NAMES[type] ?? type} ${count} 趟`)
    .join(' · ');
  const maxSec = Math.max(10, ...swim.lengths.map(item => item.seconds));
  section.innerHTML = `<div class="gps-heading"><h3>游泳逐趟详情</h3><button class="text-button" id="refresh-swim">${icon('refresh')} 更新</button></div>
    <div class="swim-summary-grid">
      <div><span>总趟数</span><strong>${swim.lengthCount}<small>趟</small></strong></div>
      <div><span>平均单趟</span><strong>${valueText(swim.avgSecondsPerLength, 1)}<small>秒</small></strong></div>
      <div><span>总划水</span><strong>${valid(swim.totalStrokes) ? valueText(swim.totalStrokes) : '—'}<small>次</small></strong></div>
      <div><span>均划水/趟</span><strong>${valid(swim.avgStrokesPerLength) ? valueText(swim.avgStrokesPerLength, 1) : '—'}<small>次</small></strong></div>
    </div>
    ${strokeSummary ? `<p class="swim-stroke-summary">泳姿分布：${escape(strokeSummary)}</p>` : ''}
    <div class="swim-bars" aria-label="逐趟耗时">${swim.lengths.map(item => {
      const h = Math.max(8, Math.round((item.seconds / maxSec) * 56));
      const tip = `第 ${item.index} 趟 · ${valueText(item.seconds, 1)} 秒${valid(item.strokeCount) ? ` · ${item.strokeCount} 次划水` : ''}${item.strokeType ? ` · ${STROKE_NAMES[item.strokeType] ?? item.strokeType}` : ''}`;
      return `<i style="height:${h}px" title="${escape(tip)}"></i>`;
    }).join('')}</div>`;
  $('#refresh-swim').onclick = () => fetchSwim(record, true);
}

const routeTime = instant => new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Singapore', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date(instant));

async function fetchRoute(record, refresh = false) {
  disposeRouteMap();
  const section = $('#gps-route');
  section.innerHTML = `<div class="gps-heading"><h3>运动路线</h3></div><div class="gps-placeholder"><span class="loading-mark"></span><p>正在加载路线…</p></div>`;
  try {
    const route = await api(`/api/workouts/${record.id}/route`, { method: 'POST', body: JSON.stringify({ refresh }) });
    state.routes.set(record.id, route);
    if (route.points?.length && !state.data.cachedRouteIds.includes(record.id)) state.data.cachedRouteIds.push(record.id);
    if ($('#workout-dialog').open && $('#workout-dialog').dataset.workoutId === record.id) renderRoute(record, route);
  } catch (error) {
    if (!$('#workout-dialog').open || $('#workout-dialog').dataset.workoutId !== record.id) return;
    section.innerHTML = `<div class="gps-heading"><h3>运动路线</h3></div><div class="gps-placeholder"><p>${escape(error.message)}</p><button class="button secondary" id="gps-retry">${error.code === 'GPS_SCOPE_REQUIRED' ? '授权读取运动 GPS' : '重试'}</button></div>`;
    $('#gps-retry').onclick = () => {
      if (error.code === 'GPS_SCOPE_REQUIRED') { $('#workout-dialog').close(); startSync(true, true); }
      else fetchRoute(record, true);
    };
  }
}

function renderRoute(record, route) {
  disposeRouteMap();
  const section = $('#gps-route');
  if (!route.points.length) {
    section?.remove();
    return;
  }
  const geometry = routeGeometry(route.points);
  const { positions, width, height } = geometry;
  const start = positions[0], end = positions.at(-1);
  const pointPaces = estimatePointPaces(route.points);
  $('#workout-dialog').classList.add('route-expanded');
  section.innerHTML = `<div class="gps-heading"><h3>运动路线</h3><div class="route-actions"><button class="text-button" id="share-route">${icon('share')} 分享路线</button><button class="text-button" id="refresh-route">${icon('refresh')} 更新</button><button class="text-button" id="export-route">${icon('download')} 导出</button></div></div>
    <div class="gps-map"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="运动路线轨迹，北向上">
      <defs><pattern id="route-grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M 40 0 L 0 0 0 40" fill="none" stroke="#e2e9d9" stroke-width=".6"/></pattern></defs>
      <rect width="${width}" height="${height}" rx="12" fill="#f0f4e9"/><rect width="${width}" height="${height}" fill="url(#route-grid)" rx="12"/>
      ${geometry.paths.map(points => `<polyline points="${points.map(point => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' ')}" fill="none" stroke="#6f9360" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}
      <circle cx="${start.x}" cy="${start.y}" r="8" fill="#567747" stroke="#fff" stroke-width="2.5"/><text x="${start.x}" y="${start.y + 3}" class="route-marker-label">起</text>
      <circle cx="${end.x}" cy="${end.y}" r="8" fill="#bd9468" stroke="#fff" stroke-width="2.5"/><text x="${end.x}" y="${end.y + 3}" class="route-marker-label">终</text>
      <circle id="gps-cursor" cx="${end.x}" cy="${end.y}" r="5" fill="#7599a3" stroke="#fff" stroke-width="2.5"/>
      <g class="route-north"><path d="M604 43V20m-5 6 5-7 5 7" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="604" y="58" text-anchor="middle">N</text></g>
      <g class="route-scale"><path d="M25 265v5h${geometry.scalePixels}v-5" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="25" y="289">约 ${geometry.scaleMeters >= 1000 ? valueText(geometry.scaleMeters / 1000, 1) + ' km' : valueText(geometry.scaleMeters, 1) + ' m'}</text></g>
    </svg></div>
    <div class="gps-slider-label"><span>${routeTime(route.points[0].time)}</span><span>${routeTime(route.points.at(-1).time)}</span></div>
    <input id="gps-point-slider" class="gps-slider" type="range" min="0" max="${route.points.length - 1}" value="${route.points.length - 1}" step="1" aria-label="选择轨迹时间点">
    <div class="gps-point-readout" aria-live="polite"></div>`;
  const mapWrapper = section.querySelector('.gps-map');
  const localSvg = mapWrapper.querySelector(':scope > svg');
  const mapElement = document.createElement('div'); mapElement.className = 'route-basemap'; mapElement.dataset.mapTone = state.mapTone;
  mapWrapper.prepend(mapElement);
  const controls = document.createElement('div'); controls.className = 'gps-map-controls';
  controls.innerHTML = `<div class="map-view-toggle" aria-label="显示方式"><button id="map-view-tiles" class="selected" aria-pressed="true">地图</button><button id="map-view-line" aria-pressed="false">纯轨迹</button></div><button class="text-button" id="fit-route">回到路线</button>`;
  mapWrapper.before(controls);
  const mapStatus = document.createElement('div'); mapStatus.className = 'gps-map-status'; mapStatus.setAttribute('role', 'status');
  mapStatus.innerHTML = '<span>正在加载地图…</span><button class="text-button" id="retry-basemap" hidden>重试底图</button>';
  mapWrapper.after(mapStatus);
  const setView = mode => {
    const tiled = mode === 'tiles';
    localSvg.style.display = tiled ? 'none' : 'block';
    mapElement.hidden = !tiled;
    $('#map-view-tiles').classList.toggle('selected', tiled); $('#map-view-line').classList.toggle('selected', !tiled);
    $('#map-view-tiles').setAttribute('aria-pressed', String(tiled)); $('#map-view-line').setAttribute('aria-pressed', String(!tiled));
    $('#fit-route').disabled = !tiled;
    if (tiled) activeRouteMap?.show();
  };
  setView('tiles');
  try {
    activeRouteMap = createRouteMap(mapElement, route, status => {
      const messages = { loading: '正在加载地图…', ready: '', partial: '部分底图未加载', failed: '底图暂未加载，已切换纯轨迹' };
      mapStatus.hidden = status === 'ready';
      mapStatus.querySelector('span').textContent = messages[status];
      $('#retry-basemap').hidden = status !== 'failed' && status !== 'partial';
      if (status === 'failed') setView('line');
    });
  } catch {
    setView('line'); mapStatus.hidden = false; mapStatus.querySelector('span').textContent = '地图暂不可用，已切换纯轨迹';
  }
  $('#map-view-tiles').onclick = () => { setView('tiles'); activeRouteMap?.show(); };
  $('#map-view-line').onclick = () => setView('line');
  $('#fit-route').onclick = () => activeRouteMap?.fit();
  $('#retry-basemap').onclick = () => { setView('tiles'); activeRouteMap?.retry(); };
  const selectPoint = index => {
    const point = route.points[index], position = positions[index];
    activeRouteMap?.selectPoint(index);
    $('#gps-cursor').setAttribute('cx', position.x); $('#gps-cursor').setAttribute('cy', position.y);
    const pace = pointPaces[index];
    section.querySelector('.gps-point-readout').innerHTML = `<div><span>时间</span><strong>${routeTime(point.time)}</strong></div><div><span title="按此前约 20 秒的距离变化估算">当时配速</span><strong>${pace.stationary ? '静止' : paceHTML(pace.secondsPerKm)}</strong></div><div><span>心率</span><strong>${valueText(point.heartRate)} <small>次/分</small></strong></div><div><span>累计距离</span><strong>${valueText(valid(point.distance) ? point.distance / 1000 : null, 2)} <small>km</small></strong></div>`;
  };
  $('#gps-point-slider').oninput = event => selectPoint(Number(event.target.value));
  selectPoint(route.points.length - 1);
  $('#share-route').onclick = () => openRouteShare(record, route);
  $('#refresh-route').onclick = () => fetchRoute(record, true);
  $('#export-route').onclick = () => {
    const blob = new Blob([JSON.stringify({ date: record.date, exercise: workoutDisplay(record).title, timezone: state.data.timezone, ...route }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), anchor = document.createElement('a');
    anchor.href = url; anchor.download = `PersonalHealth-GPS-${record.date}-${record.id.slice(0, 6)}.json`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
}

async function saveNoteData(date, text, tags, notify) {
  const saved = await api('/api/note', { method: 'PUT', body: JSON.stringify({ date, text, tags }) });
  state.data.notes = [...state.data.notes.filter(item => item.date !== saved.date), saved];
  render();
  if (notify) toast(notify);
}

function openSettings() {
  const preferences = state.data.preferences;
  const dialog = $('#settings-dialog');
  dialog.innerHTML = `<form id="settings-form">
    <div class="dialog-heading"><h2 id="settings-title">偏好与数据</h2><button type="button" class="icon-button" data-close aria-label="关闭设置">${icon('close')}</button></div>
    <div class="settings-grid">
      <label class="form-label">每日步数目标<input name="stepsGoal" type="number" min="1000" max="100000" step="100" required value="${preferences.stepsGoal}"></label>
      <label class="form-label">主睡眠目标（小时）<input name="sleepGoal" type="number" min="3" max="12" step="0.25" required value="${preferences.sleepGoal / 60}"></label>
      <label class="form-label">目标体重（kg，选填）<input name="weightGoal" type="number" min="25" max="300" step="0.1" placeholder="不设定可留空" value="${preferences.weightGoal ?? ''}"></label>
      <label class="form-label">每周活跃区间目标（分钟）<input name="azmWeeklyGoal" type="number" min="10" max="2000" step="10" required value="${preferences.azmWeeklyGoal ?? 150}"></label>
    </div>
    <fieldset><legend>首页显示指标</legend><div class="metric-choices">${Object.entries(metricInfo).map(([key, info]) => `<label><input type="checkbox" name="metrics" value="${key}" ${preferences.visibleMetrics.includes(key) ? 'checked' : ''}>${icon(info.icon)}${info.name}</label>`).join('')}</div></fieldset>
    <fieldset><legend>运动地图配色</legend><div class="tone-choices">${mapTones.map(([id, label]) => `<label><input type="radio" name="mapTone" value="${id}" ${state.mapTone === id ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div></fieldset>
    <div class="settings-tools">
      <button type="button" class="text-button" id="export-json">${icon('download')} 导出当前范围 JSON</button>
      ${window.__TAURI__ && state.data.connected ? '<button type="button" class="text-button" id="settings-connect">重新连接 Google Health</button>' : ''}
    </div>
    <details class="about-data">
      <summary>数据口径与隐私说明</summary>
      <p>所有健康记录、笔记与授权凭据只保存在这台电脑。日期按 UTC+8 归属；主睡眠按醒来日期统计且不含小睡；未采集日期留空不按零计算；单点配速按前 20 秒窗口估算。全部内容仅作个人生活参考，不构成医疗诊断。</p>
    </details>
    <p class="form-error" aria-live="polite"></p>
    <div class="dialog-actions"><button type="button" class="button secondary" data-close>取消</button><button class="button primary" type="submit">保存设置</button></div>
  </form>`;
  dialog.querySelectorAll('[data-close]').forEach(button => button.onclick = () => dialog.close());
  $('#export-json').onclick = exportJSON;
  if ($('#settings-connect')) $('#settings-connect').onclick = () => { dialog.close(); startSync(true); };
  $('#settings-form').onsubmit = async event => {
    event.preventDefault();
    const form = new FormData(event.target);
    const rawWeight = String(form.get('weightGoal') ?? '').trim();
    try {
      state.data.preferences = await api('/api/preferences', {
        method: 'PUT',
        body: JSON.stringify({
          stepsGoal: Number(form.get('stepsGoal')),
          sleepGoal: Math.round(Number(form.get('sleepGoal')) * 60),
          weightGoal: rawWeight ? Number(rawWeight) : null,
          azmWeeklyGoal: Number(form.get('azmWeeklyGoal') || 150),
          visibleMetrics: form.getAll('metrics'),
        }),
      });
      const chosenTone = String(form.get('mapTone') ?? '');
      if (mapTones.some(([id]) => id === chosenTone)) {
        state.mapTone = chosenTone;
        localStorage.setItem('personalHealth.mapTone', chosenTone);
      }
      dialog.close(); render(); toast('偏好已保存');
    } catch (error) { dialog.querySelector('.form-error').textContent = error.message; }
  };
  dialog.showModal();
}

function openNote(date) {
  const note = state.data.notes.find(item => item.date === date) ?? { text: '', tags: [] };
  const dialog = $('#note-dialog');
  dialog.innerHTML = `<form id="note-form">
    <div class="dialog-heading"><h2 id="note-title">记一笔</h2><button type="button" class="icon-button" data-close aria-label="关闭记录">${icon('close')}</button></div>
    <label class="form-label">日期<input type="date" name="date" value="${date}" required></label>
    <label class="form-label">想记住什么？<textarea name="text" rows="4" maxlength="1000" placeholder="比如：下午喝了美式，晚饭后散步很舒服…">${escape(note.text)}</textarea></label>
    <fieldset><legend>生活标签</legend><div class="tag-choices">${Object.entries(TAG_META).map(([key, meta]) => `<label><input type="checkbox" name="tags" value="${key}" ${note.tags.includes(key) ? 'checked' : ''}><span>${meta.icon} ${meta.label}</span></label>`).join('')}</div></fieldset>
    <p class="form-error" aria-live="polite"></p>
    <div class="dialog-actions"><button type="button" class="button secondary" data-close>取消</button><button class="button primary" type="submit">保存</button></div>
  </form>`;
  dialog.querySelectorAll('[data-close]').forEach(button => button.onclick = () => dialog.close());
  $('#note-form').onsubmit = async event => {
    event.preventDefault();
    const form = new FormData(event.target);
    try {
      await saveNoteData(form.get('date'), form.get('text'), form.getAll('tags'), '已保存');
      dialog.close();
      if ($('#journal-dialog').open) openJournal();
    } catch (error) { dialog.querySelector('.form-error').textContent = error.message; }
  };
  dialog.showModal();
}

function openJournal() {
  const dialog = $('#journal-dialog');
  const notes = state.data.notes.filter(note => note.text || note.tags.length).sort((a, b) => b.date.localeCompare(a.date));
  dialog.innerHTML = `<div class="dialog-heading"><h2 id="journal-title">生活记录</h2><button type="button" class="icon-button" data-close aria-label="关闭生活记录">${icon('close')}</button></div>
    ${notes.length ? `<div class="journal-modal-list">${notes.map(note => `<article class="journal-entry">
      <div class="journal-date"><strong>${dateLabel(note.date)}</strong><span>周${weekDay(note.date)}</span></div>
      <div><p>${escape(note.text || '')}</p><div class="tags">${note.tags.map(tag => `<span>${TAG_META[tag]?.icon ?? ''} ${TAG_META[tag]?.label ?? tag}</span>`).join('')}</div></div>
      <button class="text-button" data-edit-note="${note.date}">编辑</button>
    </article>`).join('')}</div>` : '<div class="empty-state">还没有生活记录，在首页点一下标签就能开始。</div>'}
    <div class="dialog-actions"><button type="button" class="button primary" id="journal-add">${icon('plus')} 记一条</button></div>`;
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  $('#journal-add').onclick = () => openNote(state.selected ?? state.data.today);
  dialog.querySelectorAll('[data-edit-note]').forEach(btn => btn.onclick = () => openNote(btn.dataset.editNote));
  if (!dialog.open) dialog.showModal();
}

function navigate(view) {
  if (view === 'trends') view = 'body';
  if (view === 'notes') { view = 'overview'; state.pendingAutoJournal = true; }
  state.view = view;
  restoreRange();
  if (view === 'sleep') state.metric = 'sleep';
  history.replaceState(null, '', '#' + view);
  render();
  if (state.pendingAutoJournal) { state.pendingAutoJournal = false; openJournal(); }
}

function openShareModal() {
  const metric = state.view === 'body' ? 'weight' : state.view === 'activity' ? 'walking' : state.metric;
  openShare(state.data, periodDays(), metric, metricInfo);
}

function bind() {
  document.querySelectorAll('[data-view]').forEach(button => button.onclick = () => navigate(button.dataset.view));
  document.querySelectorAll('[data-open-view]').forEach(button => button.onclick = () => navigate(button.dataset.openView));
  $('.brand').onclick = event => { event.preventDefault(); navigate('overview'); };
  document.querySelectorAll('[data-date]').forEach(button => button.onclick = () => { state.selected = button.dataset.date; render(); });
  document.querySelectorAll('.trend-chart').forEach(bindTrendChart);
  document.querySelectorAll('.heatmap-panel').forEach(bindHeatmap);
  document.querySelectorAll('[data-heatmap-metric]').forEach(button => button.onclick = () => { state.heatmapMetric = button.dataset.heatmapMetric; render(); });
  document.querySelectorAll('[data-heatmap-scope]').forEach(select => select.onchange = event => { state.heatmapScope = event.target.value; render(); });
  document.querySelectorAll('[data-share-heatmap]').forEach(button => button.onclick = () => openHeatmapShare(state.data, state.heatmapMetric, state.heatmapScope));
  document.querySelectorAll('[data-metric]').forEach(button => button.onclick = () => { state.metric = button.dataset.metric; render(); });
  document.querySelectorAll('[data-chart]').forEach(button => button.onclick = () => { state.metric = button.dataset.chart; render(); });
  document.querySelectorAll('[data-range]').forEach(button => button.onclick = () => {
    if (button.dataset.range === 'custom') openRange();
    else chooseRange(Number(button.dataset.range));
  });
  document.querySelectorAll('[data-settings]').forEach(button => button.onclick = openSettings);
  document.querySelectorAll('[data-note-date]').forEach(button => button.onclick = () => openNote(button.dataset.noteDate));
  document.querySelectorAll('[data-open-share]').forEach(button => button.onclick = openShareModal);
  $('#share-button').onclick = openShareModal;
  $('#sync-button').onclick = () => startSync(state.data.connected === false);
  if ($('#sidebar-sync')) $('#sidebar-sync').onclick = () => startSync(state.data.connected === false);
  if ($('#reconnect')) $('#reconnect').onclick = () => startSync(true);
  if ($('#sleep-detail')) $('#sleep-detail').onclick = () => navigate('sleep');
  if ($('#latest-day')) $('#latest-day').onclick = () => { state.selected = state.data.days.at(-1)?.date ?? state.data.today; render(); };
  if ($('#open-journal')) $('#open-journal').onclick = openJournal;
  if ($('#workout-type')) $('#workout-type').onchange = event => { state.workoutType = event.target.value; render(); };
  if ($('#workout-day-only')) $('#workout-day-only').onclick = () => { state.workoutOnlyDay = !state.workoutOnlyDay; render(); };
  if ($('#workout-gps-only')) $('#workout-gps-only').onclick = () => { state.workoutOnlyGps = !state.workoutOnlyGps; render(); };
  document.querySelectorAll('[data-workout-layout]').forEach(btn => btn.onclick = () => {
    state.workoutLayout = btn.dataset.workoutLayout;
    localStorage.setItem('personalHealth.workoutLayout', state.workoutLayout);
    render();
  });
  document.querySelectorAll('[data-workout]').forEach(button => button.onclick = () => openWorkout(button.dataset.workout));
  document.querySelectorAll('[data-load-intraday]').forEach(button => button.onclick = () => fetchIntraday(button.dataset.loadIntraday, false));
  document.querySelectorAll('[data-refresh-intraday]').forEach(button => button.onclick = () => fetchIntraday(button.dataset.refreshIntraday, true));

  // Zero-friction inline tags & 1-line note
  document.querySelectorAll('[data-quick-tag]').forEach(button => button.onclick = async () => {
    const tag = button.dataset.quickTag;
    const current = state.data.notes.find(item => item.date === state.selected) ?? { text: '', tags: [] };
    const nextTags = current.tags.includes(tag) ? current.tags.filter(t => t !== tag) : [...current.tags, tag];
    try { await saveNoteData(state.selected, current.text, nextTags); }
    catch (error) { toast(error.message); }
  });
  if ($('#quick-note-form')) {
    $('#quick-note-form').onsubmit = async event => {
      event.preventDefault();
      const text = event.currentTarget.elements.text.value;
      const current = state.data.notes.find(item => item.date === state.selected) ?? { text: '', tags: [] };
      try { await saveNoteData(state.selected, text, current.tags, '已记下'); }
      catch (error) { toast(error.message); }
    };
  }
}

let pollTimer;
async function startSync(reconnect, gps = false, { silent = false, days = Math.max(90, state.range) } = {}) {
  try {
    state.silentSync = silent;
    state.data.sync = await api(gps ? '/api/connect-gps' : reconnect ? '/api/connect' : '/api/sync', { method: 'POST', body: JSON.stringify({ days }) });
    render(); pollSync();
  } catch (error) { if (!silent) toast(error.message); }
}

function pollSync() {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(async () => {
    try {
      const status = await api('/api/sync');
      if (status.running) { state.data.sync = status; $('#sync-message').innerHTML = syncMessage(); pollSync(); }
      else {
        const wasSilent = state.silentSync;
        await load();
        if (!status.error && !wasSilent) toast('同步完成');
        state.silentSync = false;
      }
    } catch { if (!state.silentSync) toast('暂时无法连接本地服务，请重新打开应用。'); }
  }, 1200);
}

function exportJSON() {
  const start = periodDays()[0].date, end = periodDays().at(-1).date;
  const inRange = record => record.date >= start && record.date <= end;
  const blob = new Blob([JSON.stringify({ timezone: state.data.timezone, exportedAt: new Date().toISOString(), days: periodDays().filter(day => state.data.days.some(item => item.date === day.date)), weights: state.data.weights.filter(inRange), workouts: state.data.workouts.filter(inRange) }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = `PersonalHealth-${state.data.today}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', event => {
    if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    }
  });
}
$('#workout-dialog').addEventListener('close', disposeRouteMap);
function syncViewFromHash() {
  const hash = location.hash.slice(1);
  if (hash === 'trends') state.view = 'body';
  else if (hash === 'notes') { state.view = 'overview'; state.pendingAutoJournal = true; }
  else if (['overview', 'activity', 'body', 'sleep'].includes(hash)) state.view = hash;
  else state.view = 'overview';
}
function detectDesktopPlatform() {
  if (window.__PH_PLATFORM__ === 'windows' || window.__PH_PLATFORM__ === 'macos') return window.__PH_PLATFORM__;
  if (!window.__TAURI__) return null;
  const ua = `${navigator.platform ?? ''} ${navigator.userAgent ?? ''}`;
  if (/mac/i.test(ua)) return 'macos';
  if (/win/i.test(ua)) return 'windows';
  return null;
}

function initDesktopTitlebar() {
  const bar = $('#titlebar');
  const platform = detectDesktopPlatform();
  if (!bar || !platform) return;
  document.documentElement.dataset.desktopOs = platform;
  bar.hidden = false;
  bar.innerHTML = platform === 'windows'
    ? `<div class="titlebar-drag" data-tauri-drag-region></div><div class="titlebar-controls" role="group" aria-label="窗口控制"><button type="button" class="titlebar-btn" data-window-action="minimize" aria-label="最小化" title="最小化"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6h8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg></button><button type="button" class="titlebar-btn" data-window-action="maximize" aria-label="最大化" title="最大化"><svg class="icon-maximize" viewBox="0 0 12 12" aria-hidden="true"><rect x="2.5" y="2.5" width="7" height="7" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/></svg><svg class="icon-restore" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 3.5V2.5a1 1 0 0 1 1-1h4.5a1 1 0 0 1 1 1V7a1 1 0 0 1-1 1h-1M2.5 4.5h5a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1Z" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round"/></svg></button><button type="button" class="titlebar-btn titlebar-close" data-window-action="close" aria-label="关闭" title="关闭"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg></button></div>`
    : '<div class="titlebar-drag" data-tauri-drag-region></div>';

  const syncScroll = () => bar.classList.toggle('is-scrolled', window.scrollY > 8);
  syncScroll();
  window.addEventListener('scroll', syncScroll, { passive: true });
  window.addEventListener('blur', () => bar.classList.add('is-inactive'));
  window.addEventListener('focus', () => bar.classList.remove('is-inactive'));

  const tauriWin = window.__TAURI__?.window?.getCurrentWindow?.();
  if (platform === 'windows' && tauriWin) {
    const maxBtn = bar.querySelector('[data-window-action="maximize"]');
    const syncMaximized = async () => {
      try {
        const maximized = await tauriWin.isMaximized();
        maxBtn.dataset.maximized = maximized ? 'true' : 'false';
        const label = maximized ? '向下还原' : '最大化';
        maxBtn.setAttribute('aria-label', label);
        maxBtn.setAttribute('title', label);
      } catch {}
    };
    bar.querySelector('[data-window-action="minimize"]').onclick = () => tauriWin.minimize();
    maxBtn.onclick = async () => { await tauriWin.toggleMaximize(); await syncMaximized(); };
    bar.querySelector('[data-window-action="close"]').onclick = () => tauriWin.close();
    void syncMaximized();
    tauriWin.onResized?.(() => { void syncMaximized(); });
  }
}

initDesktopTitlebar();
syncViewFromHash();
window.addEventListener('hashchange', () => {
  if (!state.data) return;
  syncViewFromHash();
  restoreRange();
  render();
  if (state.pendingAutoJournal) { state.pendingAutoJournal = false; openJournal(); }
});
restoreRange();
chartWidth.addEventListener('change', () => { if (state.data) render(); });
load().then(() => {
  if (state.data.sync.running) pollSync();
  else maybeAutoSync();
}).catch(error => {
  $('#app').innerHTML = `<main class="load-error"><h1>暂时无法打开 PersonalHealth</h1><p>${escape(window.__TAURI__ ? error.message : '请确认本地服务正在运行，然后刷新页面。')}</p></main>`;
});
