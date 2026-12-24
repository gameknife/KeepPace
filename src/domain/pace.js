const finite = value => typeof value === 'number' && Number.isFinite(value);
const radians = degrees => degrees * Math.PI / 180;
const hasPosition = point => finite(point.latitude) && Math.abs(point.latitude) <= 90 && finite(point.longitude) && Math.abs(point.longitude) <= 180;

function metersBetween(a, b) {
  const latitude = radians(b.latitude - a.latitude), longitude = radians(b.longitude - a.longitude);
  const h = Math.sin(latitude / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(longitude / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function formatPace(secondsPerKm) {
  if (!finite(secondsPerKm) || secondsPerKm <= 0) return '—';
  const seconds = Math.max(1, Math.round(secondsPerKm));
  return `${Math.floor(seconds / 60)}′${String(seconds % 60).padStart(2, '0')}″`;
}

// A trailing 20-second window reduces GPS jitter. Interpolate the window boundary
// so irregular sampling does not change its duration. Never bridge track breaks.
export function estimatePointPaces(points) {
  const estimates = points.map(() => ({ secondsPerKm: null, stationary: false }));
  const times = points.map(point => Date.parse(point.time));
  const distances = new Array(points.length).fill(0);
  let start = 0, windowStart = 0;
  for (let index = 0; index < points.length; index++) {
    const point = points[index], previous = points[index - 1];
    const reset = () => { start = index; windowStart = index; };
    if (!finite(times[index]) || !hasPosition(point) || !previous || !finite(times[index - 1]) || !hasPosition(previous)) { reset(); continue; }
    const seconds = (times[index] - times[index - 1]) / 1000;
    if (point.segment !== previous.segment || seconds <= 0 || seconds > 90) { reset(); continue; }
    const hasDistance = finite(point.distance) && point.distance >= 0 && finite(previous.distance) && previous.distance >= 0;
    const meters = hasDistance ? point.distance - previous.distance : metersBetween(previous, point);
    // Counter resets and implausible jumps start a fresh estimation window.
    if (meters < 0 || meters / seconds > 30) { reset(); continue; }
    distances[index] = distances[index - 1] + meters;
    const boundary = Math.max(times[start], times[index] - 20000);
    while (windowStart + 1 < index && times[windowStart + 1] <= boundary) windowStart++;
    const next = windowStart + 1;
    const fraction = (boundary - times[windowStart]) / (times[next] - times[windowStart]);
    const boundaryDistance = distances[windowStart] + (distances[next] - distances[windowStart]) * fraction;
    const windowSeconds = (times[index] - boundary) / 1000;
    if (windowSeconds < 5) continue;
    const windowMeters = distances[index] - boundaryDistance;
    estimates[index] = windowMeters <= 0.5
      ? { secondsPerKm: null, stationary: true }
      : { secondsPerKm: windowSeconds * 1000 / windowMeters, stationary: false };
  }
  return estimates;
}
