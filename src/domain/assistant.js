import { hasMetricReading } from './heatmap.js';

const valid = value => value !== null && value !== undefined && Number.isFinite(value);
const average = values => {
  const numbers = values.filter(valid);
  return numbers.length ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : null;
};
const averageMetric = (days, key) =>
  average(days.map(day => day?.[key]).filter(value => hasMetricReading(key, value)));
const shiftDate = (date, delta) => new Date(Date.parse(`${date}T12:00:00Z`) + delta * 86400000).toISOString().slice(0, 10);
const numText = (value, decimals = 0) => valid(value) ? value.toLocaleString('zh-CN', { maximumFractionDigits: decimals }) : '—';
const shortDate = date => `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日`;
const durationCompact = minutes => {
  if (!valid(minutes)) return '—';
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60), mins = rounded % 60;
  return hours ? `${hours} 小时 ${mins} 分` : `${mins} 分钟`;
};

export const WORKOUT_NAMES = {
  WALKING: '步行',
  POWER_WALKING: '健走',
  RUNNING: '跑步',
  BIKING: '骑行',
  STRENGTH_TRAINING: '力量训练',
  WEIGHTS: '负重训练',
  WEIGHTLIFTING: '举重',
  WORKOUT: '综合锻炼',
  AEROBIC_WORKOUT: '有氧操',
  SWIMMING: '游泳',
  YOGA: '瑜伽',
  HIKING: '徒步',
  TREADMILL: '跑步机',
  SPINNING: '动感单车',
  ELLIPTICAL: '椭圆机',
  BADMINTON: '羽毛球',
  OTHER: '锻炼',
};

export const TAG_META = {
  caffeine: { icon: '☕', label: '咖啡 / 茶' },
  exercise: { icon: '🏃', label: '练爽了' },
  light_meal: { icon: '🥗', label: '轻食' },
  good_mood: { icon: '✨', label: '状态不错' },
  late: { icon: '🌙', label: '晚睡' },
  tired: { icon: '😮‍💨', label: '有点累' },
  alcohol: { icon: '🍷', label: '小酌' },
  unwell: { icon: '🤒', label: '身体不适' },
};

export function workoutDisplay(record) {
  const typeLabel = WORKOUT_NAMES[record.type] ?? (record.name || record.type);
  const raw = (record.name ?? '').trim();
  const isCustom = raw && raw !== typeLabel && raw.toLowerCase() !== String(record.type ?? '').toLowerCase();
  return {
    title: isCustom ? raw : typeLabel,
    category: isCustom && record.type !== 'OTHER' ? typeLabel : '',
    typeLabel,
  };
}

export function workoutTypeLabel(type, records = []) {
  return WORKOUT_NAMES[type] ?? records.find(record => record.type === type)?.name ?? type;
}

export function isWalkingType(type) {
  return type === 'WALKING' || type === 'POWER_WALKING';
}

export function localHour(date = new Date()) {
  const text = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Singapore', hour: 'numeric', hourCycle: 'h23' }).format(date);
  return Number(text) % 24;
}

export function relativeSyncText(lastSync, now = Date.now()) {
  if (!lastSync) return '尚未同步';
  const diffMin = Math.max(0, Math.round((now - Date.parse(lastSync)) / 60000));
  if (!Number.isFinite(diffMin)) return '已同步';
  if (diffMin < 2) return '刚刚同步';
  if (diffMin < 60) return `${diffMin} 分钟前同步`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `${diffHours} 小时前同步`;
  const diffDays = Math.round(diffHours / 24);
  return `${diffDays} 天前同步`;
}

export function computeBaselines(days, referenceDate, today) {
  const start = shiftDate(referenceDate, -30);
  const windowDays = days.filter(day => day.date >= start && day.date < referenceDate);
  const pool = windowDays.length >= 5 ? windowDays : days.filter(day => day.date < referenceDate);
  const completedPool = pool.filter(day => day.date < today);
  return {
    daysCount: pool.length,
    steps: averageMetric(completedPool, 'steps'),
    sleep: averageMetric(pool, 'sleep'),
    rhr: averageMetric(pool, 'rhr'),
    hrv: averageMetric(pool, 'hrv'),
    respiratoryRate: averageMetric(pool, 'respiratoryRate'),
    spo2: averageMetric(pool, 'spo2'),
    sleepTempDelta: averageMetric(pool, 'sleepTempDelta'),
    azm: averageMetric(completedPool, 'azm'),
    distanceKm: averageMetric(completedPool, 'distanceKm'),
    totalCalories: averageMetric(completedPool, 'totalCalories'),
  };
}

export function recoveryAssessment(day, baselines) {
  if (!day) return { status: 'none', label: '暂无数据', summary: '', flags: [] };
  const hasAny =
    hasMetricReading('rhr', day.rhr) ||
    hasMetricReading('hrv', day.hrv) ||
    valid(day.sleepTempDelta) ||
    hasMetricReading('respiratoryRate', day.respiratoryRate) ||
    hasMetricReading('spo2', day.spo2);
  if (!hasAny) return { status: 'none', label: '暂无生理恢复数据', summary: '', flags: [] };

  const flags = [];
  if (valid(day.sleepTempDelta)) {
    const threshold = valid(day.sleepTempStddev) && day.sleepTempStddev > 0 ? Math.max(0.5, day.sleepTempStddev * 1.5) : 0.6;
    if (day.sleepTempDelta >= threshold) {
      flags.push({ key: 'sleepTempDelta', tone: 'warn', text: `皮肤温度较基线高 +${numText(day.sleepTempDelta, 2)}°C` });
    } else if (day.sleepTempDelta <= -threshold) {
      flags.push({ key: 'sleepTempDelta', tone: 'info', text: `皮肤温度较基线低 ${numText(day.sleepTempDelta, 2)}°C` });
    }
  }
  if (hasMetricReading('rhr', day.rhr) && valid(baselines.rhr)) {
    const diff = day.rhr - baselines.rhr;
    if (diff >= 3) flags.push({ key: 'rhr', tone: 'warn', text: `静息心率偏高 +${Math.round(diff)} 次/分` });
    else if (diff <= -2) flags.push({ key: 'rhr', tone: 'good', text: `静息心率偏低 ${Math.round(diff)} 次/分` });
  }
  if (hasMetricReading('hrv', day.hrv) && valid(baselines.hrv)) {
    const diff = day.hrv - baselines.hrv;
    if (diff <= -Math.max(5, baselines.hrv * 0.15)) flags.push({ key: 'hrv', tone: 'warn', text: `HRV 偏低 ${Math.round(diff)} ms` });
    else if (diff >= Math.max(5, baselines.hrv * 0.15)) flags.push({ key: 'hrv', tone: 'good', text: `HRV 充沛 +${Math.round(diff)} ms` });
  }
  if (hasMetricReading('respiratoryRate', day.respiratoryRate) && valid(baselines.respiratoryRate)) {
    const diff = day.respiratoryRate - baselines.respiratoryRate;
    if (diff >= 1.5) flags.push({ key: 'respiratoryRate', tone: 'warn', text: `呼吸频率偏高 +${numText(diff, 1)} 次/分` });
  }
  if (hasMetricReading('spo2', day.spo2) && day.spo2 < 94) {
    flags.push({ key: 'spo2', tone: 'warn', text: `夜间血氧偏低 ${numText(day.spo2, 1)}%` });
  }

  const warns = flags.filter(f => f.tone === 'warn');
  if (warns.length >= 2) {
    return { status: 'recover', label: '建议放缓节奏', summary: '多项生理指标同时偏离常态，身体可能正在疲劳或恢复期，今天适合温和活动与早睡。', flags };
  }
  if (warns.length === 1) {
    return { status: 'watch', label: '略有波动', summary: `${warns[0].text}，可结合体感决定今日运动强度。`, flags };
  }
  return { status: 'steady', label: '基线平稳', summary: '夜间体温、呼吸、血氧与心率指标均落在个人常态区间。', flags };
}

export function tagCorrelations(data, minSamples = 2) {
  const noteByDate = new Map((data.notes ?? []).map(note => [note.date, note]));
  const days = data.days ?? [];
  const results = [];
  for (const [tag, meta] of Object.entries(TAG_META)) {
    const tagged = days.filter(day => noteByDate.get(day.date)?.tags?.includes(tag));
    const others = days.filter(day => !noteByDate.get(day.date)?.tags?.includes(tag));
    if (tagged.length < minSamples || others.length < 3) continue;
    const diffOf = key => {
      const a = averageMetric(tagged, key);
      const b = averageMetric(others, key);
      return valid(a) && valid(b) ? a - b : null;
    };
    const sleepDiff = diffOf('sleep');
    const hrvDiff = diffOf('hrv');
    const rhrDiff = diffOf('rhr');
    const tempDiff = diffOf('sleepTempDelta');
    const notes = [];
    if (valid(sleepDiff) && Math.abs(sleepDiff) >= 10) notes.push(`睡眠${sleepDiff > 0 ? '多' : '少'} ${Math.round(Math.abs(sleepDiff))} 分`);
    if (valid(hrvDiff) && Math.abs(hrvDiff) >= 2) notes.push(`HRV ${hrvDiff > 0 ? '+' : ''}${numText(hrvDiff, 1)} ms`);
    if (valid(rhrDiff) && Math.abs(rhrDiff) >= 1) notes.push(`静息心率 ${rhrDiff > 0 ? '+' : ''}${numText(rhrDiff, 1)}`);
    if (valid(tempDiff) && Math.abs(tempDiff) >= 0.15) notes.push(`皮肤温差 ${tempDiff > 0 ? '+' : ''}${numText(tempDiff, 2)}°C`);
    results.push({
      tag,
      icon: meta.icon,
      label: meta.label,
      count: tagged.length,
      sleepDiff,
      hrvDiff,
      rhrDiff,
      tempDiff,
      summary: notes.length ? notes.join(' · ') : '与平时生理指标基本持平',
    });
  }
  return results.sort((a, b) => b.count - a.count);
}

export function computeBmi(kg, heightCm) {
  if (!valid(kg) || !valid(heightCm) || heightCm <= 0) return null;
  const meters = heightCm / 100;
  const bmi = Math.round((kg / (meters * meters)) * 10) / 10;
  const category = bmi < 18.5 ? '偏轻' : bmi < 24 ? '正常' : bmi < 28 ? '偏高' : '偏重';
  return { bmi, category };
}

export function weeklyAzmProgress(days, referenceDate, weeklyGoal = 150) {
  if (!referenceDate) return null;
  const ref = new Date(`${referenceDate}T12:00:00Z`);
  const mondayOffset = (ref.getUTCDay() + 6) % 7;
  const weekStart = shiftDate(referenceDate, -mondayOffset);
  const weekEnd = shiftDate(weekStart, 6);
  const byDate = new Map(days.map(d => [d.date, d]));
  let total = 0, fatBurn = 0, cardio = 0, peak = 0, daysWithData = 0;
  const daily = [];
  for (let i = 0; i < 7; i++) {
    const date = shiftDate(weekStart, i);
    const day = byDate.get(date);
    const value = valid(day?.azm) ? day.azm : null;
    if (value !== null) {
      total += value;
      fatBurn += day.azmZones?.fatBurn ?? 0;
      cardio += day.azmZones?.cardio ?? 0;
      peak += day.azmZones?.peak ?? 0;
      daysWithData++;
    }
    daily.push({ date, azm: value });
  }
  if (!daysWithData) return null;
  return {
    weekStart,
    weekEnd,
    total,
    fatBurn,
    cardio,
    peak,
    goal: weeklyGoal,
    percent: Math.min(100, Math.round((total / Math.max(1, weeklyGoal)) * 100)),
    reached: total >= weeklyGoal,
    daily,
  };
}

export function computeSleepDip(intraday, sleepSession, rhr) {
  if (!intraday?.hours?.length || !sleepSession?.start || !sleepSession?.end) return null;
  const startHour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Singapore', hour: 'numeric', hourCycle: 'h23' }).format(new Date(sleepSession.start))) % 24;
  const endHour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Singapore', hour: 'numeric', hourCycle: 'h23' }).format(new Date(sleepSession.end))) % 24;
  const isSleepHour = h => startHour <= endHour ? (h >= startHour && h <= endHour) : (h >= startHour || h <= endHour);
  const sleepHours = intraday.hours.filter(item => isSleepHour(item.hour) && valid(item.hrAvg));
  const awakeHours = intraday.hours.filter(item => !isSleepHour(item.hour) && valid(item.hrAvg));
  if (!sleepHours.length) return null;
  const sleepAvg = average(sleepHours.map(item => item.hrAvg));
  const awakeAvg = average(awakeHours.map(item => item.hrAvg));
  const ref = valid(rhr) ? rhr : awakeAvg;
  const belowRefCount = valid(ref) ? sleepHours.filter(item => item.hrAvg <= ref).length : null;
  const dipPercent = valid(awakeAvg) && awakeAvg > 0 ? Math.round(((awakeAvg - sleepAvg) / awakeAvg) * 100) : null;
  return {
    sleepAvg: Math.round(sleepAvg * 10) / 10,
    awakeAvg: valid(awakeAvg) ? Math.round(awakeAvg * 10) / 10 : null,
    belowRefPercent: belowRefCount !== null ? Math.round((belowRefCount / sleepHours.length) * 100) : null,
    dipPercent,
  };
}

export function stepStreak(days, today, goal) {
  const byDate = new Map(days.map(day => [day.date, day]));
  let streak = 0;
  let cursor = byDate.get(today)?.steps >= goal ? today : shiftDate(today, -1);
  while (true) {
    const day = byDate.get(cursor);
    if (!day || !valid(day.steps) || day.steps < goal) break;
    streak++;
    cursor = shiftDate(cursor, -1);
  }
  return streak;
}

export function dailyBriefing(data, selectedDate, hour = localHour()) {
  const today = data.today;
  const day = data.days.find(item => item.date === selectedDate) ?? { date: selectedDate };
  const goal = data.preferences.stepsGoal;
  const sleepGoal = data.preferences.sleepGoal;
  const baselines = computeBaselines(data.days, selectedDate, today);
  const workouts = data.workouts.filter(record => record.date === selectedDate);
  const weightToday = data.weights.filter(record => record.date === selectedDate).at(-1);
  const note = data.notes.find(item => item.date === selectedDate);
  const streak = stepStreak(data.days, today, goal);

  if (selectedDate !== today) {
    const parts = [];
    if (hasMetricReading('sleep', day.sleep)) parts.push(`睡了 ${durationCompact(day.sleep)}`);
    if (valid(day.steps)) parts.push(`走了 ${numText(day.steps)} 步`);
    const workoutPart = workouts.length
      ? `${workoutDisplay(workouts[0]).title}${valid(workouts[0].distanceKm) ? ` ${numText(workouts[0].distanceKm, 1)} km` : ''}${workouts.length > 1 ? ` 等 ${workouts.length} 次锻炼` : ''}`
      : '';
    const subParts = [];
    if (workoutPart) subParts.push(workoutPart);
    if (weightToday) subParts.push(`体重 ${numText(weightToday.kg, 1)} kg`);
    if (note?.tags?.length) subParts.push(note.tags.slice(0, 3).map(tag => `${TAG_META[tag]?.icon ?? ''} ${TAG_META[tag]?.label ?? tag}`.trim()).join(' · '));
    return {
      headline: parts.length ? `${shortDate(selectedDate)}，${parts.join('，')}。` : `${shortDate(selectedDate)}`,
      subline: subParts.join(' · ') || '这一天没有额外记录',
    };
  }

  const greeting = hour >= 5 && hour < 11 ? '早安' : hour >= 11 && hour < 14 ? '午安' : hour >= 14 && hour < 19 ? '下午好' : hour >= 19 && hour < 23 ? '晚上好' : '夜深了';
  const details = [];
  if (workouts.length) {
    const first = workouts[0];
    details.push(`今天已完成 ${workoutDisplay(first).title}${valid(first.distanceKm) ? ` ${numText(first.distanceKm, 1)} km` : ''}${workouts.length > 1 ? ` 等 ${workouts.length} 次运动` : ''}`);
  }
  if (hasMetricReading('sleep', day.sleep) && valid(baselines.sleep)) {
    const diff = Math.round(day.sleep - baselines.sleep);
    if (Math.abs(diff) >= 15) details.push(`比平时${diff > 0 ? '多' : '少'}睡 ${Math.abs(diff)} 分钟`);
  }
  if (hasMetricReading('rhr', day.rhr) && valid(baselines.rhr)) {
    const rhrDiff = Math.round(day.rhr - baselines.rhr);
    if (rhrDiff <= -2) details.push(`静息心率 ${day.rhr}，恢复很稳`);
    else if (rhrDiff >= 3) details.push(`静息心率偏高（${day.rhr}），节奏可放缓`);
  }

  // Morning: prioritize sleep & readiness
  if (hour >= 5 && hour < 11) {
    if (hasMetricReading('sleep', day.sleep)) {
      const headline = `${greeting}，昨晚睡了 ${durationCompact(day.sleep)}。`;
      if (!details.length) {
        const diffGoal = Math.round(day.sleep - sleepGoal);
        details.push(diffGoal >= 0 ? '睡眠时间很充足，精神饱满地开始吧' : `离睡眠目标差 ${Math.abs(diffGoal)} 分钟，午后可以小憩一会儿`);
      }
      return { headline, subline: details.slice(0, 2).join(' · ') };
    }
    if (valid(day.steps) && day.steps > 0) {
      return { headline: `${greeting}，今天已经走了 ${numText(day.steps)} 步。`, subline: details[0] || (streak >= 2 ? `已连续 ${streak} 天达成步数目标` : '慢慢开启今天的好节奏') };
    }
    return { headline: `${greeting}，新的一天开始了。`, subline: streak >= 2 ? `已连续 ${streak} 天达成步数目标` : '今天也按自己的节奏来' };
  }

  // Daytime & Evening: prioritize steps progress, workouts, and wrap-up
  if (valid(day.steps)) {
    if (day.steps >= goal) {
      const headline = hour >= 23 || hour < 5
        ? `${greeting}，今天走了 ${numText(day.steps)} 步，早点休息。`
        : `${greeting}，今天走了 ${numText(day.steps)} 步，目标达成。`;
      if (streak >= 2) details.unshift(`连续第 ${streak} 天达标`);
      return { headline, subline: details.slice(0, 2).join(' · ') || '今天的活动量已经到位' };
    }
    const remaining = goal - day.steps;
    const walkMinutes = Math.max(5, Math.round(remaining / 100));
    const headline = `${greeting}，今天已走 ${numText(day.steps)} 步。`;
    const nudge = hour >= 23 || hour < 5
      ? '夜深了，明天再接着走吧'
      : `再散步约 ${walkMinutes} 分钟就能达标（还差 ${numText(remaining)} 步）`;
    return { headline, subline: [details[0], nudge].filter(Boolean).join(' · ') };
  }

  if (hasMetricReading('sleep', day.sleep)) {
    return { headline: `${greeting}，昨晚睡了 ${durationCompact(day.sleep)}。`, subline: details.slice(0, 2).join(' · ') || '今天的数据正在路上' };
  }
  return { headline: `${greeting}，今天的数据还没同步过来。`, subline: streak >= 2 ? `此前已连续 ${streak} 天达标` : '同步后这里会更新今日状态' };
}

export function assistantSignals(data, periodDays, selectedDate) {
  const today = data.today;
  const goal = data.preferences.stepsGoal;
  const baselines = computeBaselines(data.days, selectedDate, today);
  const completed = periodDays.filter(day => day.date < today && valid(day.steps));
  const reached = completed.filter(day => day.steps >= goal).length;
  const streak = stepStreak(data.days, today, goal);
  const start = periodDays[0]?.date, end = periodDays.at(-1)?.date;
  const periodWorkouts = data.workouts.filter(record => record.date >= start && record.date <= end);
  const signals = [];

  // 1. Movement rhythm
  if (completed.length) {
    const meanSteps = Math.round(average(completed.map(day => day.steps)));
    const delta = valid(baselines.steps) ? Math.round(meanSteps - baselines.steps) : null;
    const compare = delta !== null && Math.abs(delta) >= 300 ? `比常态${delta > 0 ? '多' : '少'} ${numText(Math.abs(delta))} 步` : `日均 ${numText(meanSteps)} 步`;
    const workoutText = periodWorkouts.length ? `，共锻炼 ${periodWorkouts.length} 次` : '';
    signals.push({
      tone: 'green',
      icon: 'steps',
      title: streak >= 3 ? `连续 ${streak} 天步数达标` : `${completed.length} 天里达标 ${reached} 天`,
      body: `${compare}${workoutText}。`,
    });
  } else {
    signals.push({
      tone: 'green',
      icon: 'steps',
      title: '活动节奏待展开',
      body: periodWorkouts.length ? `这段时间完成了 ${periodWorkouts.length} 次锻炼。` : '多积累几天记录，这里会自动总结你的节奏。',
    });
  }

  // 2. Sleep & Recovery vs baseline
  const sleepMean = averageMetric(periodDays, 'sleep');
  const rhrMean = averageMetric(periodDays, 'rhr');
  const hrvMean = averageMetric(periodDays, 'hrv');
  if (valid(sleepMean) || valid(rhrMean) || valid(hrvMean)) {
    let title = valid(sleepMean)
      ? `均睡 ${durationCompact(sleepMean)}`
      : valid(rhrMean)
      ? `静息心率均 ${Math.round(rhrMean)}`
      : `HRV 均 ${numText(hrvMean, 1)} ms`;
    const bits = [];
    if (valid(sleepMean) && valid(baselines.sleep)) {
      const diff = Math.round(sleepMean - baselines.sleep);
      if (Math.abs(diff) >= 12) bits.push(`比平时${diff > 0 ? '多' : '少'} ${Math.abs(diff)} 分钟`);
    }
    if (valid(rhrMean)) {
      const rhrText = `静息心率 ${Math.round(rhrMean)}`;
      if (valid(baselines.rhr) && Math.abs(rhrMean - baselines.rhr) >= 1.5) {
        bits.push(`${rhrText}（平时 ${Math.round(baselines.rhr)}）`);
      } else bits.push(rhrText);
    }
    if (valid(hrvMean)) {
      const hrvText = `HRV ${numText(hrvMean, 1)} ms`;
      if (valid(baselines.hrv) && Math.abs(hrvMean - baselines.hrv) >= 3) {
        bits.push(`${hrvText}（平时 ${numText(baselines.hrv, 1)}）`);
      } else bits.push(hrvText);
    }
    signals.push({
      tone: 'purple',
      icon: 'moon',
      title,
      body: bits.join(' · ') || '睡眠与心率节律保持稳定。',
    });
  } else {
    signals.push({
      tone: 'purple',
      icon: 'moon',
      title: '等待睡眠与恢复记录',
      body: '佩戴入睡后，这里会帮你对照自己的平时基线。',
    });
  }

  // 3. Life clue / milestone (cross-metric correlation or weight / walking highlight)
  const noteByDate = new Map(data.notes.map(note => [note.date, note]));
  const lateSleep = data.days.filter(day => hasMetricReading('sleep', day.sleep) && noteByDate.get(day.date)?.tags?.includes('late'));
  const normalSleep = data.days.filter(day => hasMetricReading('sleep', day.sleep) && !noteByDate.get(day.date)?.tags?.includes('late'));
  const rangeWeights = data.weights.filter(record => record.date >= start && record.date <= end);
  const walksWithDist = periodWorkouts.filter(record => isWalkingType(record.type) && valid(record.distanceKm));

  if (lateSleep.length >= 2 && normalSleep.length >= 3) {
    const diff = Math.round(average(normalSleep.map(d => d.sleep)) - average(lateSleep.map(d => d.sleep)));
    signals.push({
      tone: 'orange',
      icon: 'note',
      title: '生活线索：晚睡与睡眠',
      body: diff > 5 ? `标记「晚睡」的日子，平均少睡 ${diff} 分钟。` : `标记「晚睡」的日子，均睡 ${durationCompact(average(lateSleep.map(d => d.sleep)))}。`,
    });
  } else if (rangeWeights.length >= 2) {
    const delta = rangeWeights.at(-1).kg - rangeWeights[0].kg;
    signals.push({
      tone: 'orange',
      icon: 'scale',
      title: Math.abs(delta) < 0.05 ? '这段时间体重很稳' : `这段时间${delta < 0 ? '轻了' : '重了'} ${numText(Math.abs(delta), 1)} kg`,
      body: `${shortDate(rangeWeights[0].date)} ${numText(rangeWeights[0].kg, 1)} → ${shortDate(rangeWeights.at(-1).date)} ${numText(rangeWeights.at(-1).kg, 1)} kg。`,
    });
  } else if (walksWithDist.length) {
    const totalKm = walksWithDist.reduce((sum, item) => sum + item.distanceKm, 0);
    const longest = walksWithDist.reduce((best, item) => item.distanceKm > best.distanceKm ? item : best);
    signals.push({
      tone: 'orange',
      icon: 'workout',
      title: `累计步行 ${numText(totalKm, 1)} km`,
      body: `最远一次在 ${shortDate(longest.date)}，走了 ${numText(longest.distanceKm, 2)} km。`,
    });
  } else {
    signals.push({
      tone: 'orange',
      icon: 'heart',
      title: '给数字添一点生活语境',
      body: '在首页点一下今日标签，就能慢慢看出作息与状态的关系。',
    });
  }

  return signals;
}

export function bodyMilestones(allWeights, rangeWeights, weightGoal = null) {
  if (!allWeights.length) {
    return { empty: true, items: [], goal: null };
  }
  const earliest = allWeights[0], latest = allWeights.at(-1);
  const allDelta = earliest.id !== latest.id ? latest.kg - earliest.kg : null;
  const lowest = allWeights.reduce((best, item) => item.kg < best.kg ? item : best);
  const fourWeeksAgo = shiftDate(latest.date, -28);
  const recent = allWeights.filter(item => item.date >= fourWeeksAgo);
  let weeklyRate = null;
  if (recent.length >= 2) {
    const spanDays = (Date.parse(recent.at(-1).date) - Date.parse(recent[0].date)) / 86400000;
    if (spanDays >= 5) weeklyRate = (recent.at(-1).kg - recent[0].kg) / (spanDays / 7);
  }
  const latestNote = [...allWeights].reverse().find(item => item.notes?.trim());

  const items = [];
  if (allDelta !== null) {
    items.push({
      label: '一路以来',
      value: Math.abs(allDelta) < 0.05 ? '基本持平' : `${allDelta < 0 ? '累计轻了' : '累计重了'} ${numText(Math.abs(allDelta), 1)} kg`,
      detail: `${shortDate(earliest.date)} ${numText(earliest.kg, 1)} → ${shortDate(latest.date)} ${numText(latest.kg, 1)} kg`,
    });
  }
  items.push({
    label: '历史最低',
    value: `${numText(lowest.kg, 1)} kg`,
    detail: shortDate(lowest.date),
  });
  if (weeklyRate !== null) {
    items.push({
      label: '近 4 周节奏',
      value: `${weeklyRate > 0 ? '+' : ''}${numText(weeklyRate, 2)} kg/周`,
      detail: Math.abs(weeklyRate) <= 0.8 ? '变化平稳' : '变化较快',
    });
  }
  if (latestNote) {
    items.push({
      label: '最近称重备注',
      value: latestNote.notes.trim(),
      detail: `${shortDate(latestNote.date)} · ${numText(latestNote.kg, 1)} kg`,
    });
  }

  let goal = null;
  if (valid(weightGoal)) {
    const diff = latest.kg - weightGoal;
    const totalNeeded = earliest.kg - weightGoal;
    let progress = 0;
    if (Math.abs(diff) <= 0.1) progress = 100;
    else if (totalNeeded !== 0 && Math.sign(totalNeeded) === Math.sign(earliest.kg - latest.kg)) {
      progress = Math.max(0, Math.min(100, Math.round(((earliest.kg - latest.kg) / totalNeeded) * 100)));
    }
    goal = {
      target: weightGoal,
      remaining: diff,
      reached: Math.abs(diff) <= 0.1 || (totalNeeded > 0 && diff <= 0) || (totalNeeded < 0 && diff >= 0),
      progress,
    };
  }
  return { empty: false, items, goal, rangeCount: rangeWeights.length };
}

export function sleepContextClues(data, date) {
  const prevDate = shiftDate(date, -1);
  const prevWorkouts = data.workouts.filter(record => record.date === prevDate);
  const prevNote = data.notes.find(note => note.date === prevDate);
  const dayNote = data.notes.find(note => note.date === date);
  const clues = [];
  for (const workout of prevWorkouts.slice(0, 2)) {
    const { title } = workoutDisplay(workout);
    clues.push({
      kind: 'workout',
      text: `前一天 ${title}${valid(workout.distanceKm) ? ` ${numText(workout.distanceKm, 1)} km` : ''}`,
    });
  }
  if (prevNote?.tags?.length) {
    for (const tag of prevNote.tags) {
      const meta = TAG_META[tag];
      if (meta) clues.push({ kind: 'tag', text: `前一天 ${meta.icon} ${meta.label}` });
    }
  }
  if (dayNote?.tags?.length) {
    for (const tag of dayNote.tags) {
      const meta = TAG_META[tag];
      if (meta) clues.push({ kind: 'tag', text: `当天 ${meta.icon} ${meta.label}` });
    }
  }
  if (dayNote?.text) clues.push({ kind: 'note', text: dayNote.text });
  return clues;
}

export function periodRecap(data, periodDays) {
  if (!periodDays.length) return null;
  const start = periodDays[0].date, end = periodDays.at(-1).date;
  const label = periodDays.length <= 7 ? '近 7 天小结' : periodDays.length <= 31 ? '近 30 天小结' : `近 ${periodDays.length} 天小结`;
  const stepsTotal = periodDays.reduce((sum, day) => sum + (valid(day.steps) ? day.steps : 0), 0);
  const workouts = data.workouts.filter(record => record.date >= start && record.date <= end);
  const gpsCount = workouts.filter(record => record.hasGps === true).length;
  const sleepMean = averageMetric(periodDays, 'sleep');
  const weights = data.weights.filter(record => record.date >= start && record.date <= end);
  const weightDelta = weights.length >= 2 ? weights.at(-1).kg - weights[0].kg : null;
  return {
    label,
    span: `${shortDate(start)} – ${shortDate(end)}`,
    stepsTotal,
    workoutCount: workouts.length,
    gpsCount,
    sleepMean,
    weightDelta,
  };
}
