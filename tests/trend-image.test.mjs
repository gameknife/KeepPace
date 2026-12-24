import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTrendSeries,
  evaluateCurveY,
  interpolateSeriesAt,
  posterStory,
  posterTrend,
  shareReadings,
  trendPaths,
} from '../src/domain/trend-image.js';

test('share curves retain true zero, daily final weight and walking/power-walking distances', () => {
  const date = '2026-11-04', next = '2026-11-05';
  const data = {
    days: [{ date, steps: 0 }, { date: next, steps: null }],
    weights: [
      { date, at: date + 'T04:30:00Z', kg: 69.2 },
      { date, at: date + 'T10:15:00+08:00', kg: 69.8 },
      { date: next, at: next + 'T04:30:00Z', kg: 69.1 },
    ],
    workouts: [
      { date, type: 'WALKING', distanceKm: 2.5 }, { date, type: 'POWER_WALKING', distanceKm: 1 },
      { date, type: 'WALKING', distanceKm: null }, { date, type: 'RUNNING', distanceKm: 8 },
      { date: next, type: 'WALKING', distanceKm: null },
    ],
  };
  assert.deepEqual(shareReadings(data, 'steps', date, next), [{ date, value: 0 }]);
  assert.deepEqual(shareReadings(data, 'weight', date, date), [{ date, value: 69.2 }]);
  assert.deepEqual(shareReadings(data, 'walking', date, next), [{ date, value: 3.5 }]);
  data.workouts.push({ date: next, type: 'WALKING', distanceKm: 0 });
  assert.deepEqual(shareReadings(data, 'walking', next, next), [{ date: next, value: 0 }]);
});

test('poster keeps small reversals and true gap boundaries while counting only recorded days', () => {
  const readings = [1, 1, 7, 0, 1, 1, 1].map((value, i) => ({ date: '2026-10-0' + (i + 1), value }));
  readings.push({ date: '2026-10-09', value: 3 });
  const { points, hasGaps } = posterTrend(readings, readings[0].date);
  assert.equal(hasGaps, true);
  assert.equal(points.length, readings.length);
  assert.equal(points[2].value, 43 / 8);
  assert.equal(points[3].value, 1);
  assert.deepEqual(points.filter(p => p.gapBefore), [{ day: 8, value: 3, gapBefore: true }]);
  assert.equal(points[6].value, readings[6].value);
  const story = posterStory(readings, 'steps', { name: '步数', unit: '步' }, 7);
  assert.equal(story.value, 15);
  assert.match(story.story, /有 1 天.*7 步/);
  assert.equal(readings[2].value, 7);
});

test('dense poster groups never cross a gap or move its anchors', () => {
  const from = '2026-01-01';
  const readings = Array.from({ length: 160 }, (_, i) => {
    const day = i + (i < 80 ? 3 : 25);
    return { date: new Date(Date.parse(from) + day * 86400000).toISOString().slice(0, 10), value: i };
  });
  const { points, stride, hasGaps } = posterTrend(readings, from);
  assert.equal(stride, 2);
  assert.equal(hasGaps, true);
  const gap = points.findIndex(p => p.gapBefore);
  assert.deepEqual(points[gap - 1], { day: 82, value: 79 });
  assert.deepEqual(points[gap], { day: 105, value: 80, gapBefore: true });
  assert.equal(points[0].day, 3);
  assert.equal(points.at(-1).day, 184);
  assert.equal(points[1].value, 1.5);
  assert.ok(points.length < 100);
  assert.equal(posterTrend(readings.slice(0, 1), from).hasGaps, false);
  const weight = posterStory([readings[0]], 'weight', {}, 0);
  assert.match(weight.story, /记下了这一刻的体重/);
});

test('buildTrendSeries and trendPaths interpolate missing interior days while excluding them from averages', () => {
  const days = [
    { date: '2026-11-01', sleep: 420, hrv: 40 },
    { date: '2026-11-02', sleep: 440, hrv: 44 },
    { date: '2026-11-03', sleep: null, hrv: null }, // band not worn
    { date: '2026-11-04', sleep: 0, hrv: 0 },       // invalid zero physiological record
    { date: '2026-11-05', sleep: 500, hrv: 50 },
    { date: '2026-11-06', sleep: 480, hrv: 48 },
  ];

  const sleepSeries = buildTrendSeries(days, 'sleep', { denseThreshold: 30 });
  assert.equal(sleepSeries.averaged, false);
  assert.equal(sleepSeries.hasGaps, true);
  assert.deepEqual(sleepSeries.measured.map(p => [p.index, p.value]), [[0, 420], [1, 440], [4, 500], [5, 480]]);
  assert.deepEqual(sleepSeries.points.map(p => p.gapBefore), [false, false, true, false]);

  const interpDay2 = interpolateSeriesAt(sleepSeries.points, 2);
  const interpDay3 = interpolateSeriesAt(sleepSeries.points, 3);
  assert.equal(interpDay2.value, 460);
  assert.equal(interpDay3.value, 480);

  const xy = sleepSeries.points.map(p => [p.index * 100, 200 - p.displayValue / 5]);
  const paths = trendPaths(xy, false, sleepSeries.points.map(p => p.gapBefore));
  assert.equal(paths.hasGaps, true);
  assert.equal(paths.fullPath, 'M0,116 L100,112 L400,100 L500,104');
  assert.equal(paths.solidPath, 'M0,116 L100,112 M400,100 L500,104');
  assert.equal(paths.dashedPath, 'M100,112 L400,100');
  assert.equal(evaluateCurveY(xy, paths.spans, interpDay2.segIdx, interpDay2.t), 108);

  // Dense 7-day moving average uses only real recorded days inside ±3 calendar days.
  const denseDays = Array.from({ length: 40 }, (_, i) => {
    const date = new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10);
    if (i === 10 || i === 11) return { date, hrv: null };
    return { date, hrv: i < 10 ? 40 : 60 };
  });
  const denseSeries = buildTrendSeries(denseDays, 'hrv', { denseThreshold: 30 });
  assert.equal(denseSeries.averaged, true);
  assert.equal(denseSeries.hasGaps, true);
  assert.equal(denseSeries.measured.length, 38);
  // Day 9 window is [6..12]; real days are 6,7,8,9 (40) and 12 (60) => (160 + 60) / 5 = 44.
  const day9 = denseSeries.points.find(p => p.index === 9);
  const day12 = denseSeries.points.find(p => p.index === 12);
  assert.equal(day9.displayValue, 44);
  assert.equal(day12.displayValue, 56);
  assert.equal(day12.gapBefore, true);

  // Smooth cubic evaluation stays strictly between the bridged endpoints.
  const denseXy = denseSeries.points.map(p => [p.index * 10, 100 - p.displayValue]);
  const densePaths = trendPaths(denseXy, true, denseSeries.points.map(p => p.gapBefore));
  assert.match(densePaths.dashedPath, /^M90,56 C/);
  const mid = interpolateSeriesAt(denseSeries.points, 10);
  const midY = evaluateCurveY(denseXy, densePaths.spans, mid.segIdx, mid.t);
  assert.ok(midY <= 56 && midY >= 44);

  // Alternating recorded/missing days still draw a complete interpolated curve without disappearing.
  const sparseDays = [
    { date: '2026-11-01', hrv: 40 },
    { date: '2026-11-02', hrv: null },
    { date: '2026-11-03', hrv: 50 },
    { date: '2026-11-04', hrv: null },
    { date: '2026-11-05', hrv: 60 },
  ];
  const sparseSeries = buildTrendSeries(sparseDays, 'hrv');
  const sparsePaths = trendPaths(
    sparseSeries.points.map(p => [p.index * 50, 100 - p.displayValue]),
    false,
    sparseSeries.points.map(p => p.gapBefore),
  );
  assert.equal(sparsePaths.solidPath, '');
  assert.equal(sparsePaths.dashedPath, 'M0,60 L100,50 L200,40');
  assert.equal(sparsePaths.fullPath, 'M0,60 L100,50 L200,40');
});

test('shareReadings excludes missing and zero physiological readings while keeping true zero steps', () => {
  const data = {
    days: [
      { date: '2026-11-01', steps: 0, sleep: 0, hrv: 0, rhr: 0 },
      { date: '2026-11-02', steps: 5000, sleep: 420, hrv: 45, rhr: 58 },
      { date: '2026-11-03', steps: null, sleep: null, hrv: null, rhr: null },
    ],
    weights: [],
    workouts: [],
  };
  assert.deepEqual(shareReadings(data, 'steps', '2026-11-01', '2026-11-03'), [
    { date: '2026-11-01', value: 0 },
    { date: '2026-11-02', value: 5000 },
  ]);
  assert.deepEqual(shareReadings(data, 'sleep', '2026-11-01', '2026-11-03'), [{ date: '2026-11-02', value: 420 }]);
  assert.deepEqual(shareReadings(data, 'hrv', '2026-11-01', '2026-11-03'), [{ date: '2026-11-02', value: 45 }]);
  assert.deepEqual(shareReadings(data, 'rhr', '2026-11-01', '2026-11-03'), [{ date: '2026-11-02', value: 58 }]);
});
