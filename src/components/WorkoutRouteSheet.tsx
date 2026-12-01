import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { MapPin, RefreshCw, X } from "lucide-react";
import { FocusSheet } from "@keep-suite/ui";
import { estimatePointPaces, formatPace } from "../../public/pace.js";
import { workoutDisplay } from "../../public/assistant.js";
import type { MapTone, RouteData, WorkoutRecord } from "../types";

export interface WorkoutRouteSheetProps {
  workout: WorkoutRecord | null;
  route: RouteData | null;
  loading: boolean;
  error: string;
  mapTone: MapTone;
  isMobile: boolean;
  onRefreshRoute: () => void;
  onClose: () => void;
}

export function WorkoutRouteSheet({
  workout,
  route,
  loading,
  error,
  mapTone,
  isMobile,
  onRefreshRoute,
  onClose,
}: WorkoutRouteSheetProps) {
  const [sliderPct, setSliderPct] = useState(50);
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  const points = route?.points ?? [];
  const paces = useMemo(
    () => (points.length > 1 ? estimatePointPaces(points) : []),
    [points],
  );

  const activeIdx =
    points.length > 0
      ? Math.min(points.length - 1, Math.round((sliderPct / 100) * (points.length - 1)))
      : 0;
  const activePoint = points[activeIdx];
  const activePace = paces[activeIdx];

  useEffect(() => {
    setSliderPct(50);
  }, [workout?.id]);

  useEffect(() => {
    if (!workout || !mapElRef.current || points.length < 2) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const latlngs: L.LatLngExpression[] = points.map((p) => [p.lat, p.lon]);
    const map = L.map(mapElRef.current, { zoomControl: !isMobile, attributionControl: false });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18 }).addTo(map);
    const poly = L.polyline(latlngs, { color: "#4d8d60", weight: 4.5, opacity: 0.92 }).addTo(map);
    L.circleMarker(latlngs[0], { radius: 6, color: "#fff", weight: 2, fillColor: "#4d8d60", fillOpacity: 1 }).addTo(map);
    L.circleMarker(latlngs[latlngs.length - 1], { radius: 6, color: "#fff", weight: 2, fillColor: "#e07a5f", fillOpacity: 1 }).addTo(map);
    const curMarker = L.circleMarker(latlngs[activeIdx] ?? latlngs[0], {
      radius: 7,
      color: "#fff",
      weight: 2.5,
      fillColor: "#38bdf8",
      fillOpacity: 1,
    }).addTo(map);

    map.fitBounds(poly.getBounds(), { padding: [24, 24] });
    mapRef.current = map;
    markerRef.current = curMarker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [workout, points, isMobile]);

  useEffect(() => {
    if (markerRef.current && activePoint) {
      markerRef.current.setLatLng([activePoint.lat, activePoint.lon]);
    }
  }, [activePoint]);

  if (!workout) return null;

  const display = workoutDisplay(workout);
  const mins = workout.activeSeconds ? Math.round(workout.activeSeconds / 60) : null;

  return (
    <FocusSheet
      open={Boolean(workout)}
      onClose={onClose}
      variant={isMobile ? "bottom" : "focus"}
      maxWidth={740}
    >
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 14 }}>
        <div>
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 650,
              padding: "2px 9px",
              borderRadius: 999,
              background: "var(--ks-accent-soft)",
              color: "var(--ks-accent-text)",
            }}
          >
            知律 KeepPace · 运动与足迹
          </span>
          <h2 style={{ margin: "6px 0 0", fontSize: 19, fontWeight: 700 }}>{display.title}</h2>
          <p style={{ margin: "3px 0 0", fontSize: 12, color: "var(--ks-muted)" }}>
            {workout.date}
            {workout.distanceKm ? ` · ${workout.distanceKm.toFixed(2)} km` : ""}
            {mins ? ` · ${mins} 分钟` : ""}
            {workout.averageHeartRate ? ` · 均心率 ${Math.round(workout.averageHeartRate)} bpm` : ""}
          </p>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <button
            type="button"
            className="ks-tool-btn"
            title="刷新 GPS 轨迹"
            onClick={onRefreshRoute}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? "ks-spin" : ""} />
          </button>
          <button type="button" className="ks-tool-btn" onClick={onClose} aria-label="关闭">
            <X size={17} />
          </button>
        </div>
      </div>

      <div className="pace-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {loading ? (
          <div style={{ padding: "48px 12px", textAlign: "center", fontSize: 12.5, color: "var(--ks-muted)" }}>
            正在读取 GPS 轨迹…
          </div>
        ) : error ? (
          <div style={{ padding: "32px 12px", textAlign: "center", fontSize: 12.5, color: "var(--ks-muted)" }}>
            <MapPin size={22} style={{ marginBottom: 8, opacity: 0.6 }} />
            <div>{error}</div>
          </div>
        ) : points.length > 1 ? (
          <>
            <div ref={mapElRef} className={`pace-map-box tone-${mapTone}`} />
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--ks-muted)", marginBottom: 6 }}>
                <span>拖动回放任意轨迹点（{points.length} 个采样点）</span>
                <span className="ks-mono">{sliderPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={sliderPct}
                onChange={(e) => setSliderPct(Number(e.target.value))}
                style={{ width: "100%", accentColor: "var(--ks-accent)", cursor: "pointer" }}
              />
            </div>
            <div
              className="ks-tnum"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                gap: 10,
                paddingTop: 10,
                borderTop: "1px solid var(--ks-hairline)",
              }}
            >
              <div>
                <div className="ks-sync-muted">累计距离</div>
                <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                  {activePoint?.distanceM != null ? `${(activePoint.distanceM / 1000).toFixed(2)} km` : "—"}
                </div>
              </div>
              <div>
                <div className="ks-sync-muted">瞬时配速</div>
                <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                  {activePace ? `${formatPace(activePace)} /km` : "—"}
                </div>
              </div>
              <div>
                <div className="ks-sync-muted">瞬时心率</div>
                <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                  {activePoint?.heartRate ? `${Math.round(activePoint.heartRate)} bpm` : "—"}
                </div>
              </div>
              <div>
                <div className="ks-sync-muted">海拔</div>
                <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                  {activePoint?.altitudeM != null ? `${Math.round(activePoint.altitudeM)} m` : "—"}
                </div>
              </div>
            </div>
          </>
        ) : (
          <div style={{ padding: "32px 12px", textAlign: "center", fontSize: 12.5, color: "var(--ks-muted)" }}>
            本次运动无 GPS 路线点记录。
          </div>
        )}
      </div>
    </FocusSheet>
  );
}
