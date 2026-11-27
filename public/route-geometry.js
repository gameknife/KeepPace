export function routeGeometry(points, width = 640, height = 300) {
  if (!points.length) return { positions: [], paths: [], scaleMeters: 0, scalePixels: 0, width, height };
  const rad = value => value * Math.PI / 180;
  const latitude = points.reduce((sum, point) => sum + point.latitude, 0) / points.length;
  const origin = points[0], radius = 6371000;
  const raw = points.map(point => ({
    x: radius * rad(((point.longitude - origin.longitude + 540) % 360) - 180) * Math.cos(rad(latitude)),
    y: -radius * rad(point.latitude - origin.latitude),
  }));
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const point of raw) { minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x); minY = Math.min(minY, point.y); maxY = Math.max(maxY, point.y); }
  const scale = Math.min((width - 88) / Math.max(10, maxX - minX), (height - 88) / Math.max(10, maxY - minY));
  const centerX = (minX + maxX) / 2, centerY = (minY + maxY) / 2;
  const positions = raw.map(point => ({ x: width / 2 + (point.x - centerX) * scale, y: height / 2 + (point.y - centerY) * scale }));
  const paths = []; let current = [];
  positions.forEach((point, index) => {
    if (index && points[index].segment !== points[index - 1].segment) { paths.push(current); current = []; }
    current.push(point);
  });
  if (current.length) paths.push(current);
  const target = 95 / scale, power = 10 ** Math.floor(Math.log10(target));
  const scaleMeters = [1, 2, 5, 10].map(value => value * power).filter(value => value <= target).at(-1) ?? power;
  return { positions, paths, scaleMeters, scalePixels: scaleMeters * scale, width, height };
}
