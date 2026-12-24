// OSM expects geographic WGS84 coordinates; Leaflet handles the Web Mercator
// projection. Do not apply a GCJ-02 offset to these original GPS points.
export function mapCoordinates(points) {
  let previous;
  return points.map(point => {
    let longitude = point.longitude;
    if (previous !== undefined) {
      while (longitude - previous > 180) longitude -= 360;
      while (longitude - previous < -180) longitude += 360;
    }
    previous = longitude;
    return [point.latitude, longitude];
  });
}

export function createRouteMap(container, route, onStatus = () => {}) {
  const L = globalThis.L;
  if (!L) throw new Error('地图组件未能加载，请刷新页面。');
  const coordinates = mapCoordinates(route.points);
  if (!coordinates.length) throw new Error('没有可显示的 GPS 坐标。');
  let destroyed = false, loaded = 0, failed = 0, slowTimer;
  const map = L.map(container, { zoomControl: true, scrollWheelZoom: false, minZoom: 2, maxZoom: 19, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false });
  container.setAttribute('role', 'region');
  container.setAttribute('aria-label', 'OpenStreetMap 运动轨迹地图');
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, maxNativeZoom: 19, updateWhenIdle: true, keepBuffer: 1,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
  });
  const status = value => { if (!destroyed) onStatus(value); };
  tiles.on('loading', () => status('loading'));
  tiles.on('tileload', () => { loaded++; clearTimeout(slowTimer); });
  tiles.on('tileerror', () => { failed++; });
  tiles.on('load', () => status(!loaded ? 'failed' : failed ? 'partial' : 'ready'));
  tiles.addTo(map);
  slowTimer = setTimeout(() => { if (!loaded) status('failed'); }, 12000);
  const groups = []; let current = [];
  coordinates.forEach((coordinate, index) => {
    if (index && route.points[index].segment !== route.points[index - 1].segment) { groups.push(current); current = []; }
    current.push(coordinate);
  });
  if (current.length) groups.push(current);
  for (const group of groups) {
    if (group.length > 1) {
      L.polyline(group, { color: '#fafbf6', weight: 7.5, opacity: .95, interactive: false }).addTo(map);
      L.polyline(group, { color: '#2f5d44', weight: 4.2, opacity: .98, interactive: false }).addTo(map);
    }
  }
  const endpoint = (coordinate, label, type) => L.marker(coordinate, {
    icon: L.divIcon({ className: `route-endpoint ${type}`, html: `<span>${label}</span>`, iconSize: [23, 23], iconAnchor: [11.5, 11.5] }),
    keyboard: true, title: label === '起' ? '轨迹起点' : '轨迹终点',
  }).addTo(map);
  endpoint(coordinates[0], '起', 'start'); endpoint(coordinates.at(-1), '终', 'end');
  const cursor = L.circleMarker(coordinates.at(-1), { radius: 6, color: '#fff', weight: 3, fillColor: '#5a8494', fillOpacity: 1, interactive: false }).addTo(map);
  L.control.scale({ imperial: false, position: 'bottomleft', maxWidth: 105 }).addTo(map);
  const bounds = L.latLngBounds(coordinates);
  const fit = () => { if (!destroyed) { map.invalidateSize({ pan: false }); map.fitBounds(bounds, { padding: [38, 38], maxZoom: 17, animate: false }); } };
  const observer = new ResizeObserver(() => { if (!destroyed && container.offsetWidth) map.invalidateSize({ pan: false }); });
  observer.observe(container);
  requestAnimationFrame(fit);
  return {
    selectPoint(index) { if (!destroyed && coordinates[index]) cursor.setLatLng(coordinates[index]); },
    fit,
    show() { requestAnimationFrame(() => { if (!destroyed) map.invalidateSize({ pan: false }); }); },
    retry() { loaded = 0; failed = 0; tiles.redraw(); },
    destroy() { if (!destroyed) { destroyed = true; clearTimeout(slowTimer); observer.disconnect(); map.remove(); } },
  };
}
