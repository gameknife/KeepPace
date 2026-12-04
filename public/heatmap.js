const DAY_MS = 86400000;

const POSITIVE_ONLY_METRICS = new Set([
  'sleep',
  'rhr',
  'hrv',
  'spo2',
  'respiratoryRate',
  'weight',
  'totalCalories',
]);

/** Whether a day's reading counts as recorded (physiological metrics require > 0). */
export function hasMetricReading(metric, value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  return POSITIVE_ONLY_METRICS.has(metric) ? value > 0 : true;
}

const formatNumber = (value, decimals = 0) =>
  value.toLocaleString('zh-CN', { maximumFractionDigits: decimals });

export const formatMinutes = minutes => {
  if (!Number.isFinite(minutes)) return '—';
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? `${h}小时${String(m).padStart(2, '0')}分` : `${m}分钟`;
};

export const shiftDate = (date, delta) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + delta * DAY_MS).toISOString().slice(0, 10);

const monthDay = date => `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日`;

export const HEATMAP_METRICS = {
  steps: {
    key: 'steps',
    name: '步数',
    shortName: '步数',
    icon: 'steps',
    unit: '步',
    color: 'green',
    description: '每日总步数',
    palette: ['#eef1e8', '#d3e4c8', '#9cc48e', '#5c9368', '#2e6249'],
    formatValue: v => `${formatNumber(Math.round(v))} 步`,
    formatTotal: v => ({ number: formatNumber(Math.round(v)), unit: '步' }),
    formatAvg: v => `${formatNumber(Math.round(v))} 步`,
    totalLabel: '累计步数',
    heroLead: '累计走了',
    trackStreak: true,
  },
  distance: {
    key: 'distance',
    name: '锻炼距离',
    shortName: '锻炼距离',
    icon: 'pin',
    unit: 'km',
    color: 'blue',
    description: '每日锻炼累计距离',
    palette: ['#eef1e8', '#cde2e4', '#8ebbc4', '#4f8fa0', '#295f72'],
    formatValue: v => `${formatNumber(v, 2)} km`,
    formatTotal: v => ({ number: formatNumber(v, 1), unit: 'km' }),
    formatAvg: v => `${formatNumber(v, 2)} km`,
    totalLabel: '累计锻炼距离',
    heroLead: '累计锻炼距离',
    trackStreak: true,
  },
  calories: {
    key: 'calories',
    name: '活动消耗',
    shortName: '活动消耗',
    icon: 'pulse',
    unit: 'kcal',
    color: 'orange',
    description: '每日活动消耗热量（不含基础代谢）',
    palette: ['#eef1e8', '#f2dccb', '#e0b08e', '#c47e56', '#964e32'],
    formatValue: v => `${formatNumber(Math.round(v))} kcal`,
    formatTotal: v => ({ number: formatNumber(Math.round(v)), unit: 'kcal' }),
    formatAvg: v => `${formatNumber(Math.round(v))} kcal`,
    totalLabel: '累计活动消耗',
    heroLead: '累计活动消耗',
    trackStreak: true,
  },
  azm: {
    key: 'azm',
    name: '活跃区间',
    shortName: '活跃区间',
    icon: 'pulse',
    unit: '分钟',
    color: 'green',
    description: '每日活跃区间分钟数',
    palette: ['#eef1e8', '#d7e7cf', '#9fc591', '#5a946a', '#2c6449'],
    formatValue: v => `${formatNumber(Math.round(v))} 分钟`,
    formatTotal: v => ({ number: formatNumber(Math.round(v)), unit: '分钟' }),
    formatAvg: v => `${formatNumber(v, 1)} 分钟`,
    totalLabel: '累计活跃区间',
    heroLead: '累计活跃区间',
    trackStreak: true,
  },
  sleep: {
    key: 'sleep',
    name: '睡眠时长',
    shortName: '睡眠',
    icon: 'moon',
    unit: '小时',
    color: 'purple',
    description: '每日主睡眠时长',
    palette: ['#eef1e8', '#e1d9ec', '#baa8d4', '#8a73af', '#5b4682'],
    formatValue: v => formatMinutes(v),
    formatTotal: v => ({ number: formatNumber(v / 60, 1), unit: '小时' }),
    formatAvg: v => formatMinutes(v),
    totalLabel: '累计睡眠',
    heroLead: '平均每晚睡了',
    trackStreak: false,
  },
};

export const HEATMAP_METRIC_KEYS = Object.keys(HEATMAP_METRICS);

export function heatmapValues(data, metric) {
  const values = new Map();
  if (metric === 'steps' || metric === 'sleep' || metric === 'azm') {
    for (const day of data.days ?? []) {
      const value = day[metric];
      if (hasMetricReading(metric, value)) values.set(day.date, value);
    }
    return values;
  }
  if (metric === 'calories') {
    for (const day of data.days ?? []) {
      if (Number.isFinite(day.activeCalories)) values.set(day.date, day.activeCalories);
    }
    if (values.size) return values;
  }
  const field = metric === 'distance' ? 'distanceKm' : metric === 'calories' ? 'calories' : null;
  if (!field) return values;
  for (const workout of data.workouts ?? []) {
    const value = workout[field];
    if (Number.isFinite(value) && workout.date) {
      values.set(workout.date, (values.get(workout.date) ?? 0) + value);
    }
  }
  return values;
}

export function availableHeatmapYears(data) {
  const years = new Set();
  const add = date => {
    if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      years.add(Number(date.slice(0, 4)));
    }
  };
  add(data.today);
  for (const day of data.days ?? []) add(day.date);
  for (const workout of data.workouts ?? []) add(workout.date);
  return [...years].sort((a, b) => b - a);
}

export function computeThresholds(positiveValues, metric, preferences = {}) {
  if (!positiveValues.length) return [0, 0, 0];
  const sorted = [...positiveValues].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted.at(-1);
  if (min === max) {
    const goal = metric === 'steps'
      ? (preferences.stepsGoal || 10000)
      : metric === 'sleep'
        ? (preferences.sleepGoal || 480)
        : max;
    const base = Math.max(goal, max);
    return [base * 0.25, base * 0.5, base * 0.85];
  }
  const quantile = p => {
    const pos = (sorted.length - 1) * p;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  };
  const q1 = quantile(0.25);
  const q2 = quantile(0.5);
  const q3 = quantile(0.75);
  if (q1 < q2 && q2 < q3) return [q1, q2, q3];
  const span = max - min;
  return [min + span * 0.25, min + span * 0.5, min + span * 0.75];
}

export function intensityLevel(value, thresholds) {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const [t1, t2, t3] = thresholds;
  if (value >= t3 && t3 > 0) return 4;
  if (value >= t2 && t2 > 0) return 3;
  if (value >= t1 && t1 > 0) return 2;
  return 1;
}

export function buildHeatmapGrid(data, metric, scope = 'rolling') {
  const info = HEATMAP_METRICS[metric] ?? HEATMAP_METRICS.steps;
  const values = heatmapValues(data, info.key);
  const latestDataDate = data.days?.at(-1)?.date;
  const anchor = data.today ?? latestDataDate ?? new Date().toISOString().slice(0, 10);
  const effectiveEnd = latestDataDate && latestDataDate > anchor ? latestDataDate : anchor;

  let startDate;
  let endDate;
  let scopeLabel;
  if (/^\d{4}$/.test(String(scope))) {
    const year = String(scope);
    startDate = `${year}-01-01`;
    endDate = `${year}-12-31`;
    scopeLabel = `${year} 年`;
  } else {
    endDate = effectiveEnd;
    startDate = shiftDate(endDate, -364);
    scopeLabel = '近一年';
  }

  // Monday = 0, ..., Sunday = 6
  const mondayIndex = date => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
  const gridStart = shiftDate(startDate, -mondayIndex(startDate));
  const gridEnd = shiftDate(endDate, 6 - mondayIndex(endDate));

  const trackStreak = info.trackStreak !== false;
  const inRangePositive = [];
  let recordedDays = 0;
  let activeDays = 0;
  let total = 0;
  let maxDay = null;
  let longestStreak = trackStreak ? 0 : null;
  let runningStreak = 0;

  for (let date = startDate; date <= endDate; date = shiftDate(date, 1)) {
    const value = values.has(date) ? values.get(date) : null;
    if (value !== null) {
      recordedDays++;
      total += value;
      if (!maxDay || value > maxDay.value) maxDay = { date, value };
      if (value > 0) {
        activeDays++;
        inRangePositive.push(value);
        if (trackStreak) {
          runningStreak++;
          if (runningStreak > longestStreak) longestStreak = runningStreak;
        }
      } else if (trackStreak) {
        runningStreak = 0;
      }
    } else if (trackStreak) {
      runningStreak = 0;
    }
  }

  const thresholds = computeThresholds(inRangePositive, info.key, data.preferences);
  const weeks = [];
  const months = [];

  for (let date = gridStart; date <= gridEnd;) {
    const weekIndex = weeks.length;
    const week = [];
    let firstOfMonth = null;
    for (let dow = 0; dow < 7; dow++) {
      const inRange = date >= startDate && date <= endDate;
      const value = inRange && values.has(date) ? values.get(date) : null;
      const level = inRange ? intensityLevel(value, thresholds) : -1;
      if (inRange && date.endsWith('-01')) firstOfMonth = Number(date.slice(5, 7));
      week.push({
        date,
        dow,
        inRange,
        value,
        level,
        isToday: date === anchor,
        isFuture: date > effectiveEnd,
      });
      date = shiftDate(date, 1);
    }
    if (firstOfMonth !== null) {
      const prev = months.at(-1);
      if (!prev || weekIndex - prev.weekIndex >= 3) {
        months.push({ weekIndex, label: `${firstOfMonth}月` });
      }
    } else if (weekIndex === 0) {
      const firstInRange = week.find(cell => cell.inRange);
      if (firstInRange && Number(firstInRange.date.slice(8)) <= 14) {
        months.push({ weekIndex: 0, label: `${Number(firstInRange.date.slice(5, 7))}月` });
      }
    }
    weeks.push(week);
  }

  const average = recordedDays ? total / recordedDays : null;
  const maxDayLabel = maxDay ? `${monthDay(maxDay.date)} · ${info.formatValue(maxDay.value)}` : '—';

  return {
    metric: info.key,
    info,
    scope: /^\d{4}$/.test(String(scope)) ? String(scope) : 'rolling',
    scopeLabel,
    startDate,
    endDate,
    weeks,
    months,
    thresholds,
    stats: {
      recordedDays,
      activeDays,
      total,
      average,
      maxDay,
      maxDayLabel,
      longestStreak,
    },
  };
}
