import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assistantSignals, bodyMilestones, computeBaselines, computeBmi, computeSleepDip, dailyBriefing,
  isWalkingType, periodRecap, recoveryAssessment, sleepContextClues, tagCorrelations,
  weeklyAzmProgress, workoutDisplay,
} from '../src/domain/assistant.js';

test('workoutDisplay keeps meaningful custom titles and recognizes power walking / aerobic workout', () => {
  assert.deepEqual(
    workoutDisplay({ type: 'STRENGTH_TRAINING', name: '晨间核心强化与下肢紧致循环' }),
    { title: '晨间核心强化与下肢紧致循环', category: '力量训练', typeLabel: '力量训练' },
  );
  assert.deepEqual(
    workoutDisplay({ type: 'WALKING', name: '步行' }),
    { title: '步行', category: '', typeLabel: '步行' },
  );
  assert.deepEqual(
    workoutDisplay({ type: 'POWER_WALKING', name: '' }),
    { title: '健走', category: '', typeLabel: '健走' },
  );
  assert.deepEqual(
    workoutDisplay({ type: 'AEROBIC_WORKOUT', name: '' }),
    { title: '有氧操', category: '', typeLabel: '有氧操' },
  );
  assert.equal(isWalkingType('WALKING'), true);
  assert.equal(isWalkingType('POWER_WALKING'), true);
  assert.equal(isWalkingType('RUNNING'), false);
});

test('dailyBriefing adapts to time of day and past dates using real records', () => {
  const data = {
    today: '2026-11-27',
    preferences: { stepsGoal: 10000, sleepGoal: 480 },
    days: [
      { date: '2026-11-25', steps: 11000, sleep: 420, rhr: 60 },
      { date: '2026-11-26', steps: 10500, sleep: 430, rhr: 60 },
      { date: '2026-11-27', steps: 7600, sleep: 455, rhr: 58 },
    ],
    workouts: [{ date: '2026-11-27', type: 'WALKING', name: '步行', distanceKm: 3.2 }],
    weights: [{ id: 'w1', date: '2026-11-26', kg: 68.0 }],
    notes: [{ date: '2026-11-26', text: '散步很舒服', tags: ['exercise'] }],
  };

  const morning = dailyBriefing(data, '2026-11-27', 8);
  assert.match(morning.headline, /早安.*7 小时 35 分/);
  assert.match(morning.subline, /步行 3\.2 km/);

  const afternoon = dailyBriefing(data, '2026-11-27', 16);
  assert.match(afternoon.headline, /下午好.*7,600 步/);
  assert.match(afternoon.subline, /再散步约 24 分钟.*2,400 步/);

  const past = dailyBriefing(data, '2026-11-26', 16);
  assert.match(past.headline, /11月26日.*7 小时 10 分.*10,500 步/);
  assert.match(past.subline, /体重 68 kg/);
});

test('bodyMilestones computes cumulative progress, lowest weight, and optional goal', () => {
  const weights = [
    { id: '1', date: '2026-07-19', kg: 84.0, notes: '' },
    { id: '2', date: '2026-11-01', kg: 70.0, notes: '' },
    { id: '3', date: '2026-11-25', kg: 67.4, notes: '晨起空腹' },
    { id: '4', date: '2026-11-27', kg: 67.7, notes: '' },
  ];
  const result = bodyMilestones(weights, weights, 65.0);
  assert.equal(result.empty, false);
  assert.match(result.items[0].value, /累计轻了 16\.3 kg/);
  assert.equal(result.items[1].value, '67.4 kg');
  assert.equal(result.goal.target, 65.0);
  assert.equal(result.goal.reached, false);
  assert.ok(result.goal.progress > 80 && result.goal.progress < 90);
});

test('sleepContextClues links previous-day workouts and life tags to selected night', () => {
  const data = {
    workouts: [{ date: '2026-11-26', type: 'WALKING', name: '步行', distanceKm: 5.5 }],
    notes: [
      { date: '2026-11-26', text: '', tags: ['caffeine', 'late'] },
      { date: '2026-11-27', text: '早上醒来很精神', tags: ['good_mood'] },
    ],
  };
  const clues = sleepContextClues(data, '2026-11-27');
  assert.ok(clues.some(c => c.text.includes('前一天 步行 5.5 km')));
  assert.ok(clues.some(c => c.text.includes('咖啡 / 茶')));
  assert.ok(clues.some(c => c.text.includes('早上醒来很精神')));
});

test('assistantSignals surfaces baseline comparison without boilerplate disclaimers', () => {
  const data = {
    today: '2026-11-27',
    preferences: { stepsGoal: 10000, sleepGoal: 480 },
    days: [
      { date: '2026-11-20', steps: 10200, sleep: 440, rhr: 60, hrv: 40 },
      { date: '2026-11-21', steps: 10500, sleep: 450, rhr: 59, hrv: 42 },
      { date: '2026-11-22', steps: 9800, sleep: 430, rhr: 60, hrv: 41 },
      { date: '2026-11-23', steps: 11200, sleep: 460, rhr: 58, hrv: 44 },
      { date: '2026-11-24', steps: 10800, sleep: 455, rhr: 58, hrv: 45 },
      { date: '2026-11-25', steps: 11400, sleep: 470, rhr: 57, hrv: 46 },
      { date: '2026-11-26', steps: 10900, sleep: 465, rhr: 57, hrv: 47 },
    ],
    workouts: [{ date: '2026-11-26', type: 'POWER_WALKING', name: '健走', distanceKm: 6.1 }],
    weights: [],
    notes: [],
  };
  const signals = assistantSignals(data, data.days, '2026-11-26');
  assert.equal(signals.length, 3);
  assert.match(signals[0].title, /连续 4 天/);
  assert.match(signals[2].title, /累计步行 6\.1 km/);
  assert.doesNotMatch(JSON.stringify(signals), /不作健康诊断|不包含小睡|单位为次\/分/);
});

test('recoveryAssessment, tagCorrelations, computeBmi, weeklyAzmProgress, and computeSleepDip compute accurate insights', () => {
  const baselines = { rhr: 60, hrv: 45, respiratoryRate: 13.0, spo2: 96.5 };
  const recover = recoveryAssessment(
    { rhr: 65, hrv: 34, sleepTempDelta: 0.75, sleepTempStddev: 0.3, respiratoryRate: 15.0, spo2: 96.2 },
    baselines,
  );
  assert.equal(recover.status, 'recover');
  assert.ok(recover.flags.length >= 3);

  const steady = recoveryAssessment(
    { rhr: 60, hrv: 46, sleepTempDelta: 0.05, respiratoryRate: 13.1, spo2: 97.0 },
    baselines,
  );
  assert.equal(steady.status, 'steady');

  const corr = tagCorrelations({
    days: [
      { date: '2026-11-01', sleep: 360, hrv: 35, rhr: 64, sleepTempDelta: 0.3 },
      { date: '2026-11-02', sleep: 370, hrv: 36, rhr: 63, sleepTempDelta: 0.25 },
      { date: '2026-11-03', sleep: 450, hrv: 48, rhr: 58, sleepTempDelta: 0.0 },
      { date: '2026-11-04', sleep: 460, hrv: 49, rhr: 58, sleepTempDelta: -0.05 },
      { date: '2026-11-05', sleep: 455, hrv: 47, rhr: 59, sleepTempDelta: 0.02 },
    ],
    notes: [
      { date: '2026-11-01', tags: ['alcohol'] },
      { date: '2026-11-02', tags: ['alcohol'] },
    ],
  });
  assert.equal(corr.length, 1);
  assert.equal(corr[0].tag, 'alcohol');
  assert.ok(corr[0].sleepDiff < -50);
  assert.ok(corr[0].hrvDiff < -10);

  assert.deepEqual(computeBmi(69.5, 177), { bmi: 22.2, category: '正常' });
  assert.equal(computeBmi(69.5, null), null);

  const azm = weeklyAzmProgress([
    { date: '2026-11-23', azm: 40, azmZones: { fatBurn: 30, cardio: 10, peak: 0 } },
    { date: '2026-11-25', azm: 120, azmZones: { fatBurn: 80, cardio: 30, peak: 10 } },
  ], '2026-11-26', 150);
  assert.equal(azm.total, 160);
  assert.equal(azm.reached, true);
  assert.equal(azm.fatBurn, 110);

  const dip = computeSleepDip(
    {
      hours: [
        { hour: 1, hrAvg: 55 },
        { hour: 2, hrAvg: 54 },
        { hour: 3, hrAvg: 56 },
        { hour: 12, hrAvg: 75 },
        { hour: 14, hrAvg: 80 },
      ],
    },
    { start: '2026-11-25T16:30:00Z', end: '2026-11-25T20:00:00Z' },
    58,
  );
  assert.equal(dip.sleepAvg, 55);
  assert.equal(dip.belowRefPercent, 100);
  assert.ok(dip.dipPercent > 20);
});

test('baselines, periodRecap, and assistantSignals exclude missing and zero physiological days from averages', () => {
  const days = [
    { date: '2026-11-01', steps: 8000, sleep: 420, hrv: 40, rhr: 60 },
    { date: '2026-11-02', steps: 9000, sleep: null, hrv: null, rhr: null },
    { date: '2026-11-03', steps: 8500, sleep: 0, hrv: 0, rhr: 0 },
    { date: '2026-11-04', steps: 9500, sleep: 480, hrv: 50, rhr: 56 },
    { date: '2026-11-05', steps: 10000 },
  ];
  const baselines = computeBaselines(days, '2026-11-06', '2026-11-06');
  assert.equal(baselines.sleep, 450);
  assert.equal(baselines.hrv, 45);
  assert.equal(baselines.rhr, 58);

  const data = {
    today: '2026-11-06',
    preferences: { stepsGoal: 10000, sleepGoal: 480 },
    days,
    workouts: [],
    weights: [],
    notes: [],
  };
  const recap = periodRecap(data, days);
  assert.equal(recap.sleepMean, 450);

  const hrvOnlyDays = [
    { date: '2026-11-01', hrv: 42 },
    { date: '2026-11-02', hrv: null },
    { date: '2026-11-03', hrv: 48 },
  ];
  const signals = assistantSignals({ ...data, days: hrvOnlyDays }, hrvOnlyDays, '2026-11-03');
  assert.match(signals[1].title, /HRV 均 45 ms/);
});
