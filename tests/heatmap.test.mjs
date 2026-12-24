import test from 'node:test';
import assert from 'node:assert/strict';
import {
  availableHeatmapYears,
  buildHeatmapGrid,
  computeThresholds,
  hasMetricReading,
  heatmapValues,
  intensityLevel,
} from '../src/domain/heatmap.js';

test('heatmapValues extracts daily steps, sleep, and aggregates workout distance and calories', () => {
  const data = {
    days: [
      { date: '2026-11-01', steps: 0, sleep: 420 },
      { date: '2026-11-02', steps: 9500, sleep: null },
      { date: '2026-11-03', steps: null, sleep: 480 },
    ],
    workouts: [
      { date: '2026-11-01', distanceKm: 2.5, calories: 180 },
      { date: '2026-11-01', distanceKm: 1.5, calories: 120 },
      { date: '2026-11-02', distanceKm: 0, calories: null },
      { date: '2026-11-03', distanceKm: null, calories: 350 },
    ],
  };

  assert.deepEqual([...heatmapValues(data, 'steps')], [['2026-11-01', 0], ['2026-11-02', 9500]]);
  assert.deepEqual([...heatmapValues(data, 'sleep')], [['2026-11-01', 420], ['2026-11-03', 480]]);
  assert.deepEqual([...heatmapValues(data, 'distance')], [['2026-11-01', 4], ['2026-11-02', 0]]);
  assert.deepEqual([...heatmapValues(data, 'calories')], [['2026-11-01', 300], ['2026-11-03', 350]]);
});

test('buildHeatmapGrid produces 365-day rolling grid and full calendar year grid with streaks and levels', () => {
  const data = {
    today: '2026-11-04',
    preferences: { stepsGoal: 10000, sleepGoal: 480 },
    days: [
      { date: '2025-12-30', steps: 5000 },
      { date: '2026-10-31', steps: 3000 },
      { date: '2026-11-01', steps: 6000 },
      { date: '2026-11-02', steps: 9000 },
      { date: '2026-11-03', steps: 14000 },
      { date: '2026-11-04', steps: 0 },
    ],
    workouts: [],
  };

  assert.deepEqual(availableHeatmapYears(data), [2026, 2025]);

  const rolling = buildHeatmapGrid(data, 'steps', 'rolling');
  assert.equal(rolling.startDate, '2025-11-05');
  assert.equal(rolling.endDate, '2026-11-04');
  const inRangeRolling = rolling.weeks.flat().filter(cell => cell.inRange);
  assert.equal(inRangeRolling.length, 365);
  assert.equal(rolling.stats.recordedDays, 6);
  assert.equal(rolling.stats.activeDays, 5);
  assert.equal(rolling.stats.longestStreak, 4);
  assert.equal(rolling.stats.maxDay.date, '2026-11-03');
  assert.equal(inRangeRolling.find(c => c.date === '2026-11-04').level, 0);
  assert.equal(inRangeRolling.find(c => c.date === '2026-11-03').level, 4);

  const year2026 = buildHeatmapGrid(data, 'steps', '2026');
  assert.equal(year2026.startDate, '2026-01-01');
  assert.equal(year2026.endDate, '2026-12-31');
  assert.equal(year2026.weeks.flat().filter(cell => cell.inRange).length, 365);
  assert.equal(year2026.stats.recordedDays, 5);
  assert.equal(year2026.stats.total, 32000);
});

test('intensityLevel handles empty, zero, single positive value, and spread values', () => {
  const spread = computeThresholds([1000, 4000, 7000, 12000], 'steps');
  assert.equal(intensityLevel(null, spread), 0);
  assert.equal(intensityLevel(0, spread), 0);
  assert.equal(intensityLevel(1000, spread), 1);
  assert.equal(intensityLevel(4000, spread), 2);
  assert.equal(intensityLevel(7000, spread), 3);
  assert.equal(intensityLevel(12000, spread), 4);

  const single = computeThresholds([10000], 'steps', { stepsGoal: 10000 });
  assert.equal(intensityLevel(10000, single), 4);
  assert.equal(intensityLevel(2000, single), 1);
});

test('annual sleep heatmap omits consecutive streak and excludes missing or zero-minute nights from averages', () => {
  assert.equal(hasMetricReading('sleep', 0), false);
  assert.equal(hasMetricReading('sleep', null), false);
  assert.equal(hasMetricReading('sleep', 420), true);
  assert.equal(hasMetricReading('hrv', 0), false);
  assert.equal(hasMetricReading('rhr', 0), false);
  assert.equal(hasMetricReading('steps', 0), true);

  const data = {
    today: '2026-11-10',
    preferences: { stepsGoal: 10000, sleepGoal: 480 },
    days: [
      { date: '2026-11-01', sleep: 420 },
      { date: '2026-11-02', sleep: 480 },
      { date: '2026-11-03', sleep: null }, // band not worn
      { date: '2026-11-04', sleep: 0 },    // invalid zero sleep
      // 2026-11-05 missing entirely
      { date: '2026-11-06', sleep: 450 },
    ],
    workouts: [],
  };

  assert.deepEqual([...heatmapValues(data, 'sleep')], [
    ['2026-11-01', 420],
    ['2026-11-02', 480],
    ['2026-11-06', 450],
  ]);

  const sleepYear = buildHeatmapGrid(data, 'sleep', '2026');
  assert.equal(sleepYear.info.trackStreak, false);
  assert.equal(sleepYear.stats.longestStreak, null);
  assert.equal(sleepYear.stats.recordedDays, 3);
  assert.equal(sleepYear.stats.total, 1350);
  assert.equal(sleepYear.stats.average, 450);
  assert.deepEqual(sleepYear.stats.maxDay, { date: '2026-11-02', value: 480 });
});
