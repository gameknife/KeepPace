export function routeFromRows(rows) {
  const numeric = value => value === '' || value === undefined || value === null || !Number.isFinite(Number(value)) ? null : Number(value);
  const points = [];
  let segment = 0, gap = false, previousGroup = null;
  for (const value of rows) {
    const latitude = numeric(value.latitude_deg), longitude = numeric(value.longitude_deg);
    const timestamp = Date.parse(value.time);
    if (latitude === null || longitude === null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || !Number.isFinite(timestamp)) { gap = true; continue; }
    const group = value.group;
    const previous = points.at(-1);
    if (previous && (gap || group !== previousGroup || timestamp - Date.parse(previous.time) > 90000 || timestamp < Date.parse(previous.time))) segment++;
    points.push({
      time: new Date(timestamp).toISOString(), latitude, longitude, segment,
      altitude: numeric(value.altitude_m), distance: numeric(value.distance_m),
      heartRate: numeric(value.heart_rate_bpm), speed: numeric(value.speed_mps),
    });
    gap = false; previousGroup = group;
  }
  let distanceMeters = 0;
  const rad = value => value * Math.PI / 180;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1], b = points[index];
    if (a.segment !== b.segment) continue;
    const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
    distanceMeters += 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
  }
  return { points, pointCount: points.length, totalTrackpoints: rows.length, distanceMeters, segmentCount: points.length ? segment + 1 : 0 };
}
