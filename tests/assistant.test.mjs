import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assistantSignals, bodyMilestones, dailyBriefing, isWalkingType,
  sleepContextClues, workoutDisplay,
} from '../public/assistant.js';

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
