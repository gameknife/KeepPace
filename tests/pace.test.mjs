import test from 'node:test';
import assert from 'node:assert/strict';
import { estimatePointPaces, formatPace } from '../src/domain/pace.js';

const point = (seconds, distance, extra = {}) => ({ time: new Date(Date.UTC(2026, 10, 4, 4, 0, seconds)).toISOString(), distance, latitude: 0, longitude: 0, segment: 0, ...extra });

test('pace uses a trailing time window with interpolation and waits for enough samples', () => {
  const points = [point(0, 0), point(4, 8), point(10, 20), point(25, 60), point(30, 70)];
  const estimates = estimatePointPaces(points);
  assert.equal(estimates[0].secondsPerKm, null);
  assert.equal(estimates[1].secondsPerKm, null);
  assert.equal(estimates[2].secondsPerKm, 500);
  assert.equal(estimates[3].secondsPerKm, 400);
  assert.equal(estimates[4].secondsPerKm, 400);
  assert.equal(points.at(-1).distance, 70);
});

test('track breaks, invalid times, counter resets and jumps restart the estimation window', () => {
  for (const [broken, resumed] of [
    [point(30, 60, { segment: 1 }), point(40, 80, { segment: 1 })],
    [point(120, 60), point(130, 80)],
    [point(15, 60), point(25, 80)],
    [point(20, 60), point(30, 80)],
    [point(30, 0), point(40, 20)],
    [point(30, 10000), point(40, 10020)],
  ]) {
    const estimates = estimatePointPaces([point(0, 0), point(10, 20), point(20, 40), broken, resumed]);
    assert.equal(estimates[3].secondsPerKm, null);
    assert.equal(estimates[3].stationary, false);
    assert.equal(estimates[4].secondsPerKm, 500);
  }
  const invalid = estimatePointPaces([point(0, 0), point(10, 20, { latitude: null }), point(20, 40), point(30, 60)]);
  assert.equal(invalid[2].secondsPerKm, null);
  assert.equal(invalid[3].secondsPerKm, 500);
});

test('a stop becomes stationary as earlier movement leaves the window; missing data is not a stop', () => {
  const estimates = estimatePointPaces([point(0, 0), point(10, 20), point(20, 20), point(30, 20), point(40, 20)]);
  assert.equal(estimates[2].secondsPerKm, 1000);
  assert.deepEqual(estimates[3], { secondsPerKm: null, stationary: true });
  assert.deepEqual(estimates[4], { secondsPerKm: null, stationary: true });
  assert.deepEqual(estimatePointPaces([point(0, null), point(10, null, { latitude: null })])[1], { secondsPerKm: null, stationary: false });
});

test('missing cumulative distance falls back to geographic distance, including the dateline', () => {
  const estimate = estimatePointPaces([point(0, null), point(10, null, { latitude: 0.0001 })])[1];
  assert.ok(Math.abs(estimate.secondsPerKm - 899.3216) < 0.01);
  const crossing = estimatePointPaces([point(0, null, { longitude: 179.999 }), point(10, null, { longitude: -179.999 })])[1];
  assert.ok(Math.abs(crossing.secondsPerKm - 44.966) < 0.01);
});

test('pace formatting carries rounded seconds and never displays invalid or infinite values', () => {
  assert.equal(formatPace(570.630787), '9′31″');
  assert.equal(formatPace(599.6), '10′00″');
  for (const value of [null, undefined, 0, -1, NaN, Infinity]) assert.equal(formatPace(value), '—');
});
