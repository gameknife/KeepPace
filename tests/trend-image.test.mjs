import test from 'node:test';
import assert from 'node:assert/strict';
import { posterStory, posterTrend, shareReadings } from '../public/trend-image.js';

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
