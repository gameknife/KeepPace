import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTrackCsv } from '../legacy/server/routes.mjs';
import { routeGeometry } from '../src/domain/route-geometry.js';
import { mapCoordinates } from '../src/domain/route-map.js';

const header = 'time,activity,lap,sport,latitude_deg,longitude_deg,altitude_m,distance_m,heart_rate_bpm,cadence_rpm,speed_mps,watts\n';

test('GPS zero coordinates are real values; missing GPS creates a break instead of a fabricated point', () => {
  const route = parseTrackCsv(header +
    '2026-11-04T04:00:00Z,1,1,Walking,0,0,0,0,100,,,\n' +
    '2026-11-04T04:00:01Z,1,1,Walking,,,,,101,,,\n' +
    '2026-11-04T04:00:02Z,1,1,Walking,0,0.001,,111,,,,\n');
  assert.equal(route.pointCount, 2); assert.equal(route.totalTrackpoints, 3);
  assert.equal(route.points[0].latitude, 0); assert.equal(route.points[0].longitude, 0);
  assert.equal(route.points[0].distance, 0); assert.equal(route.points[1].heartRate, null);
  assert.equal(route.segmentCount, 2); assert.equal(route.distanceMeters, 0);
});

test('track distance does not bridge lap changes or missing time intervals', () => {
  const route = parseTrackCsv(header +
    '2026-11-04T04:00:00Z,1,1,Walking,0,0,,0,,,,\n' +
    '2026-11-04T04:00:01Z,1,1,Walking,0,0.001,,111,,,,\n' +
    '2026-11-04T04:00:02Z,1,2,Walking,0,1,,222,,,,\n' +
    '2026-11-04T04:10:00Z,1,2,Walking,0,2,,333,,,,\n');
  assert.ok(Math.abs(route.distanceMeters - 111.195) < .01);
  assert.equal(route.segmentCount, 3);
});

test('empty tracks, fractional timestamps, CSV quotes and invalid coordinates are handled', () => {
  assert.equal(parseTrackCsv(header).pointCount, 0);
  const route = parseTrackCsv(header +
    '2026-11-04T04:00:00.125Z,1,1,"Cycling, ""outdoor""",1.3,103.8,,,120,,,\r\n' +
    '2026-11-04T04:00:01Z,1,1,Walking,91,103.8,,,,,,\n');
  assert.equal(route.pointCount, 1); assert.equal(route.points[0].time, '2026-11-04T04:00:00.125Z');
  assert.throws(() => parseTrackCsv('time,activity\n'), /Invalid track columns/);
});

test('local route projection is finite for one point and across the date line; gaps stay separate', () => {
  const single = routeGeometry([{ latitude: 1.3, longitude: 103.8, segment: 0 }]);
  assert.equal(single.positions[0].x, 320); assert.equal(single.positions[0].y, 150);
  const geometry = routeGeometry([{ latitude: 0, longitude: 179.999, segment: 0 }, { latitude: .001, longitude: -179.999, segment: 1 }]);
  assert.equal(geometry.paths.length, 2);
  for (const point of geometry.positions) { assert.ok(point.x >= 40 && point.x <= 600); assert.ok(point.y >= 40 && point.y <= 260); }
  assert.ok(geometry.scaleMeters > 0); assert.ok(geometry.scalePixels > 0);
});

test('OSM receives unchanged WGS84 positions in mainland China, Hong Kong and other regions', () => {
  const points = Object.freeze([
    Object.freeze({ latitude: 39.908823, longitude: 116.39747, segment: 0 }),
    Object.freeze({ latitude: 22.3193, longitude: 114.1694, segment: 1 }),
    Object.freeze({ latitude: 1.3521, longitude: 103.8198, segment: 2 }),
  ]);
  const mapped = mapCoordinates(points);
  assert.deepEqual(mapped, points.map(point => [point.latitude, point.longitude]));
  assert.equal(points[0].longitude, 116.39747);
});

test('date-line unwrap only affects display coordinates and leaves raw GPS untouched', () => {
  const points = [{ latitude: 0, longitude: 179.999 }, { latitude: .001, longitude: -179.999 }];
  const coordinates = mapCoordinates(points);
  assert.ok(Math.abs(coordinates[1][1] - coordinates[0][1]) < .01);
  assert.equal(points[1].longitude, -179.999);
});
