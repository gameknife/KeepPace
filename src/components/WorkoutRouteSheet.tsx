import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  Compass,
  Download,
  Map as MapIcon,
  MapPin,
  RefreshCw,
  Share2,
  Waves,
  X,
} from "lucide-react";
import { FocusSheet } from "@keep-suite/ui";
import { workoutDisplay } from "../domain/assistant.js";
import { estimatePointPaces, formatPace } from "../domain/pace.js";
import { routeGeometry } from "../domain/route-geometry.js";
import { mapCoordinates } from "../domain/route-map.js";
import type { MapTone, RouteData, SwimData, WorkoutRecord } from "../types";
import {
  dateLabel,
  fmtClock,
  fmtRouteTime,
  HR_ZONE_META,
  paceText,
  secondsText,
  STROKE_NAMES,
  valid,
  valueText,
} from "../utils/format";

export interface WorkoutRouteSheetProps {
  workout: WorkoutRecord | null;
  route: RouteData | null;
  routeLoading: boolean;
  routeError: string;
  routeErrorCode?: string;
  swim: SwimData | null;
  swimLoading: boolean;
  swimError: string;
  hasRoute: boolean;
  isSwim: boolean;
  mapTone: MapTone;
  timezone: string;
  isMobile: boolean;
  privacyMasked?: boolean;
  onRefreshRoute: () => void;
  onRefreshSwim: () => void;
  onAuthorizeGps: () => void;
  onShareRoute: (workout: WorkoutRecord, route: RouteData) => void;
  onClose: () => void;
}

interface PaceEstimate {
  secondsPerKm: number | null;
  stationary: boolean;
}

interface RouteGeomResult {
  positions: Array<{ x: number; y: number }>;
  paths: Array<Array<{ x: number; y: number }>>;
  scaleMeters: number;
  scalePixels: number;
  width: number;
  height: number;
}

export function WorkoutRouteSheet({
  workout,
  route,
  routeLoading,
  routeError,
  routeErrorCode,
  swim,
  swimLoading,
  swimError,
  hasRoute,
  isSwim,
  mapTone,
  timezone,
  isMobile,
  privacyMasked = false,
  onRefreshRoute,
  onRefreshSwim,
  onAuthorizeGps,
  onShareRoute,
  onClose,
}: WorkoutRouteSheetProps) {
  const [pointIdx, setPointIdx] = useState(0);
  const [mapViewMode, setMapViewMode] = useState<"tiles" | "line">("tiles");
  const [tileStatus, setTileStatus] = useState<"loading" | "ready" | "partial" | "failed">("loading");
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tilesRef = useRef<L.TileLayer | null>(null);
  const boundsRef = useRef<L.LatLngBounds | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  const mask = (v: string, placeholder = "••") => (privacyMasked ? placeholder : v);

  const points = route?.points ?? [];
  const coordinates = useMemo(
    () => (points.length > 0 ? (mapCoordinates(points) as Array<[number, number]>) : []),
    [points],
  );
  const paces = useMemo(
    () => (points.length > 0 ? (estimatePointPaces(points) as PaceEstimate[]) : []),
    [points],
  );
  const geometry = useMemo(
    () => (points.length > 0 ? (routeGeometry(points, 640, 300) as RouteGeomResult) : null),
    [points],
  );

  useEffect(() => {
    if (points.length > 0) {
      setPointIdx(points.length - 1);
      setMapViewMode("tiles");
      setTileStatus("loading");
    } else {
      setPointIdx(0);
    }
  }, [workout?.id, points.length]);

  const safeIdx = points.length > 0 ? Math.min(points.length - 1, Math.max(0, pointIdx)) : 0;
  const activePoint = points[safeIdx];
  const activePace = paces[safeIdx];
  const activePos = geometry?.positions[safeIdx];

  useEffect(() => {
    if (!workout || !mapElRef.current || coordinates.length < 2 || mapViewMode !== "tiles") return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    let destroyed = false;
    let loaded = 0;
    let failed = 0;
    setTileStatus("loading");

    const map = L.map(mapElRef.current, {
      zoomControl: !isMobile,
      scrollWheelZoom: false,
      minZoom: 2,
      maxZoom: 19,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    });
    map.attributionControl.setPrefix(false);

    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      maxNativeZoom: 19,
      attribution: "© OpenStreetMap 贡献者",
      updateWhenIdle: true,
      keepBuffer: 1,
    });

    const slowTimer = window.setTimeout(() => {
      if (!destroyed && loaded === 0) {
        setTileStatus("failed");
        setMapViewMode("line");
      }
    }, 12000);

    tiles.on("loading", () => {
      if (!destroyed) setTileStatus("loading");
    });
    tiles.on("tileload", () => {
      loaded++;
      window.clearTimeout(slowTimer);
    });
    tiles.on("tileerror", () => {
      failed++;
    });
    tiles.on("load", () => {
      if (destroyed) return;
      if (!loaded) {
        setTileStatus("failed");
        setMapViewMode("line");
      } else if (failed) {
        setTileStatus("partial");
      } else {
        setTileStatus("ready");
      }
    });
    tiles.addTo(map);

    // Group coordinates by GPS segment so track breaks are never bridged
    const groups: Array<Array<[number, number]>> = [];
    let current: Array<[number, number]> = [];
    coordinates.forEach((coord, idx) => {
      if (idx > 0 && points[idx].segment !== points[idx - 1].segment) {
        groups.push(current);
        current = [];
      }
      current.push(coord);
    });
    if (current.length) groups.push(current);

    for (const group of groups) {
      if (group.length > 1) {
        L.polyline(group, { color: "#ffffff", weight: 7, opacity: 0.9, interactive: false }).addTo(map);
        L.polyline(group, { color: "#326644", weight: 4, opacity: 0.96, interactive: false }).addTo(map);
      }
    }

    const endpoint = (coord: [number, number], label: string, bg: string) =>
      L.marker(coord, {
        icon: L.divIcon({
          className: "pace-route-endpoint",
          html: `<span style="background:${bg}">${label}</span>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
        title: label === "起" ? "轨迹起点" : "轨迹终点",
      }).addTo(map);

    endpoint(coordinates[0], "起", "#3d7a55");
    endpoint(coordinates.at(-1)!, "终", "#c97a4b");

    const curMarker = L.circleMarker(coordinates[safeIdx] ?? coordinates.at(-1)!, {
      radius: 6.5,
      color: "#ffffff",
      weight: 2.5,
      fillColor: "#38bdf8",
      fillOpacity: 1,
      interactive: false,
    }).addTo(map);

    L.control.scale({ imperial: false, position: "bottomleft", maxWidth: 105 }).addTo(map);

    const bounds = L.latLngBounds(coordinates);
    boundsRef.current = bounds;
    mapRef.current = map;
    tilesRef.current = tiles;
    markerRef.current = curMarker;

    const fit = () => {
      if (!destroyed) {
        map.invalidateSize({ pan: false });
        map.fitBounds(bounds, { padding: [32, 32], maxZoom: 17, animate: false });
      }
    };
    const observer = new ResizeObserver(() => {
      if (!destroyed && mapElRef.current?.offsetWidth) {
        map.invalidateSize({ pan: false });
      }
    });
    observer.observe(mapElRef.current);
    requestAnimationFrame(fit);

    return () => {
      destroyed = true;
      window.clearTimeout(slowTimer);
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      tilesRef.current = null;
      boundsRef.current = null;
      markerRef.current = null;
    };
  }, [workout, coordinates, points, isMobile, mapViewMode]);

  useEffect(() => {
    const coord = coordinates[safeIdx];
    if (markerRef.current && coord) {
      markerRef.current.setLatLng(coord);
    }
  }, [safeIdx, coordinates]);

  if (!workout) return null;

  const display = workoutDisplay(workout) as { title: string; category: string };
  const zones = HR_ZONE_META.map((z) => ({
    ...z,
    secs: workout.heartRateZones?.[z.workoutKey],
  })).filter((z) => valid(z.secs) && (z.secs as number) > 0);
  const zoneTotal = zones.reduce((sum, z) => sum + (z.secs as number), 0);

  const handleExportRoute = () => {
    if (!route) return;
    const blob = new Blob(
      [
        JSON.stringify(
          {
            date: workout.date,
            exercise: display.title,
            timezone,
            ...route,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `KeepPace-GPS-${workout.date}-${workout.id.slice(0, 6)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleFitMap = () => {
    if (mapRef.current && boundsRef.current) {
      mapRef.current.invalidateSize({ pan: false });
      mapRef.current.fitBounds(boundsRef.current, { padding: [32, 32], maxZoom: 17, animate: false });
    }
  };

  const handleRetryTiles = () => {
    setMapViewMode("tiles");
    setTileStatus("loading");
    tilesRef.current?.redraw();
  };

  return (
    <FocusSheet
      open={Boolean(workout)}
      onClose={onClose}
      variant={isMobile ? "bottom" : "focus"}
      maxWidth={820}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 650,
                  padding: "2px 9px",
                  borderRadius: 999,
                  background: "var(--ks-accent-soft)",
                  color: "var(--ks-accent-text)",
                }}
              >
                知律 KeepPace · 锻炼详情
              </span>
              {display.category && <span className="ks-sync-badge">{display.category}</span>}
              {workout.source?.label && (
                <span className="ks-sync-badge">{workout.source.label}</span>
              )}
            </div>
            <h2 style={{ margin: "6px 0 0", fontSize: 20, fontWeight: 700 }}>{display.title}</h2>
            <p className="ks-sync-muted ks-tnum" style={{ margin: "4px 0 0", fontSize: 12 }}>
              {dateLabel(workout.date)} {fmtClock(workout.start)}–{fmtClock(workout.end)}
            </p>
          </div>
          <button type="button" className="ks-tool-btn" onClick={onClose} aria-label="关闭">
            <X size={17} />
          </button>
        </div>

        {/* 8-Metric Workout Summary Grid */}
        <dl className="pace-card pace-detail-metrics ks-tnum">
          <div>
            <dt>距离</dt>
            <dd>{mask(valid(workout.distanceKm) ? `${valueText(workout.distanceKm, 2)} km` : "—")}</dd>
          </div>
          <div>
            <dt>有效时长</dt>
            <dd>{secondsText(workout.activeSeconds)}</dd>
          </div>
          <div>
            <dt>平均配速</dt>
            <dd>{mask(paceText(workout.averagePaceSecondsPerKm))}</dd>
          </div>
          <div>
            <dt>平均心率</dt>
            <dd>
              {mask(valid(workout.averageHeartRate) ? `${valueText(workout.averageHeartRate)} 次/分` : "—")}
            </dd>
          </div>
          <div>
            <dt>消耗热量</dt>
            <dd>{mask(valid(workout.calories) ? `${valueText(workout.calories)} kcal` : "—")}</dd>
          </div>
          <div>
            <dt>步数</dt>
            <dd>{mask(valid(workout.steps) ? `${valueText(workout.steps)} 步` : "—")}</dd>
          </div>
          <div>
            <dt>活跃区间</dt>
            <dd>
              {mask(
                valid(workout.activeZoneMinutes) ? `${valueText(workout.activeZoneMinutes)} 分钟` : "—",
              )}
            </dd>
          </div>
          <div>
            <dt>总时长</dt>
            <dd>{secondsText(workout.elapsedSeconds)}</dd>
          </div>
        </dl>

        {/* GPS Route Section */}
        {hasRoute && (
          <section className="pace-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="pace-card-head" style={{ marginBottom: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <MapPin size={15} style={{ color: "var(--ks-accent-text)" }} />
                <h3 className="pace-card-title">运动路线</h3>
                {points.length > 0 && (
                  <span className="ks-sync-muted">（{points.length} 个采样点）</span>
                )}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {route && points.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="ks-btn"
                      style={{ height: 28, fontSize: 12, padding: "0 9px" }}
                      onClick={() => onShareRoute(workout, route)}
                    >
                      <Share2 size={12} /> 分享路线
                    </button>
                    <button
                      type="button"
                      className="ks-btn"
                      style={{ height: 28, fontSize: 12, padding: "0 9px" }}
                      onClick={handleExportRoute}
                    >
                      <Download size={12} /> 导出
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="ks-btn"
                  style={{ height: 28, fontSize: 12, padding: "0 9px" }}
                  disabled={routeLoading}
                  onClick={onRefreshRoute}
                >
                  <RefreshCw size={12} className={routeLoading ? "ks-spin" : ""} /> 更新
                </button>
              </div>
            </div>

            {routeLoading ? (
              <div className="pace-empty">正在读取 GPS 轨迹…</div>
            ) : routeError ? (
              <div className="pace-empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                <div>{routeError}</div>
                {routeErrorCode === "GPS_SCOPE_REQUIRED" ? (
                  <button
                    type="button"
                    className="ks-btn ks-btn-primary"
                    onClick={() => {
                      onClose();
                      onAuthorizeGps();
                    }}
                  >
                    授权读取运动 GPS
                  </button>
                ) : (
                  <button type="button" className="ks-btn" onClick={onRefreshRoute}>
                    重试
                  </button>
                )}
              </div>
            ) : points.length > 1 && geometry ? (
              <>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <div className="ks-seg" role="group" aria-label="地图显示方式">
                    <button
                      type="button"
                      className={`ks-seg-btn ${mapViewMode === "tiles" ? "is-active" : ""}`}
                      style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                      onClick={() => setMapViewMode("tiles")}
                    >
                      <MapIcon size={12} /> 地图
                    </button>
                    <button
                      type="button"
                      className={`ks-seg-btn ${mapViewMode === "line" ? "is-active" : ""}`}
                      style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                      onClick={() => setMapViewMode("line")}
                    >
                      <Compass size={12} /> 纯轨迹
                    </button>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {mapViewMode === "tiles" && tileStatus !== "ready" && (
                      <span className="ks-sync-muted" style={{ fontSize: 12 }}>
                        {tileStatus === "loading"
                          ? "正在加载地图…"
                          : tileStatus === "partial"
                          ? "部分底图未加载"
                          : "底图加载失败"}
                      </span>
                    )}
                    {(tileStatus === "failed" || tileStatus === "partial") && (
                      <button
                        type="button"
                        className="ks-btn"
                        style={{ height: 28, fontSize: 12, padding: "0 9px" }}
                        onClick={handleRetryTiles}
                      >
                        重试底图
                      </button>
                    )}
                    {mapViewMode === "tiles" && (
                      <button
                        type="button"
                        className="ks-btn"
                        style={{ height: 28, fontSize: 12, padding: "0 9px" }}
                        onClick={handleFitMap}
                      >
                        回到路线
                      </button>
                    )}
                  </div>
                </div>

                {mapViewMode === "tiles" ? (
                  <div ref={mapElRef} className={`pace-map-box tone-${mapTone}`} />
                ) : (
                  <div className="pace-svg-route-box">
                    <svg
                      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
                      style={{ width: "100%", height: "auto", display: "block" }}
                      role="img"
                      aria-label="运动路线纯轨迹图，北向上"
                    >
                      <defs>
                        <pattern id="pace-route-grid" width="36" height="36" patternUnits="userSpaceOnUse">
                          <path
                            d="M 36 0 L 0 0 0 36"
                            fill="none"
                            stroke="var(--ks-border)"
                            strokeWidth="0.7"
                          />
                        </pattern>
                      </defs>
                      <rect width={geometry.width} height={geometry.height} rx={12} fill="var(--ks-surface-subtle)" />
                      <rect width={geometry.width} height={geometry.height} rx={12} fill="url(#pace-route-grid)" />
                      {geometry.paths.map((seg, idx) =>
                        seg.length > 1 ? (
                          <polyline
                            key={idx}
                            points={seg.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ")}
                            fill="none"
                            stroke="var(--ks-accent)"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ) : null,
                      )}
                      {geometry.positions[0] && (
                        <g>
                          <circle
                            cx={geometry.positions[0].x}
                            cy={geometry.positions[0].y}
                            r={9}
                            fill="#3d7a55"
                            stroke="#fff"
                            strokeWidth={2}
                          />
                          <text
                            x={geometry.positions[0].x}
                            y={geometry.positions[0].y + 3.2}
                            textAnchor="middle"
                            fill="#fff"
                            fontSize="9"
                            fontWeight="700"
                          >
                            起
                          </text>
                        </g>
                      )}
                      {geometry.positions.at(-1) && (
                        <g>
                          <circle
                            cx={geometry.positions.at(-1)!.x}
                            cy={geometry.positions.at(-1)!.y}
                            r={9}
                            fill="#c97a4b"
                            stroke="#fff"
                            strokeWidth={2}
                          />
                          <text
                            x={geometry.positions.at(-1)!.x}
                            y={geometry.positions.at(-1)!.y + 3.2}
                            textAnchor="middle"
                            fill="#fff"
                            fontSize="9"
                            fontWeight="700"
                          >
                            终
                          </text>
                        </g>
                      )}
                      {activePos && (
                        <circle
                          cx={activePos.x}
                          cy={activePos.y}
                          r={6}
                          fill="#38bdf8"
                          stroke="#fff"
                          strokeWidth={2.5}
                        />
                      )}
                      {/* North arrow */}
                      <g fill="var(--ks-muted)" stroke="var(--ks-muted)">
                        <path d="M604 42V20m-5 6 5-7 5 7" fill="none" strokeWidth="1.5" />
                        <text x="604" y="56" textAnchor="middle" stroke="none" fontSize="11" fontWeight="600">
                          N
                        </text>
                      </g>
                      {/* Scale bar */}
                      <g fill="var(--ks-muted)" stroke="var(--ks-muted)">
                        <path
                          d={`M24 266v5h${geometry.scalePixels}v-5`}
                          fill="none"
                          strokeWidth="1.5"
                        />
                        <text x="24" y="287" stroke="none" fontSize="11">
                          约{" "}
                          {geometry.scaleMeters >= 1000
                            ? `${valueText(geometry.scaleMeters / 1000, 1)} km`
                            : `${valueText(geometry.scaleMeters, 0)} m`}
                        </text>
                      </g>
                    </svg>
                  </div>
                )}

                <div>
                  <div
                    className="ks-tnum ks-sync-muted"
                    style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}
                  >
                    <span>{fmtRouteTime(points[0]?.time)}</span>
                    <span>拖动回放轨迹点</span>
                    <span>{fmtRouteTime(points.at(-1)?.time)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={points.length - 1}
                    step={1}
                    value={safeIdx}
                    onChange={(e) => setPointIdx(Number(e.target.value))}
                    aria-label="选择轨迹时间点"
                    style={{ width: "100%", accentColor: "var(--ks-accent)", cursor: "pointer" }}
                  />
                </div>

                <div className="pace-four-mini ks-tnum" aria-live="polite">
                  <div className="pace-mini-stat">
                    <span>时间</span>
                    <strong className="ks-tnum">{fmtRouteTime(activePoint?.time)}</strong>
                  </div>
                  <div className="pace-mini-stat">
                    <span title="按此前约 20 秒的距离变化估算">当时配速</span>
                    <strong>
                      {mask(
                        activePace?.stationary
                          ? "静止"
                          : activePace?.secondsPerKm
                          ? `${formatPace(activePace.secondsPerKm)} /km`
                          : "—",
                      )}
                    </strong>
                  </div>
                  <div className="pace-mini-stat">
                    <span>瞬时心率</span>
                    <strong>
                      {mask(
                        valid(activePoint?.heartRate)
                          ? `${Math.round(activePoint.heartRate)} bpm`
                          : "—",
                      )}
                    </strong>
                  </div>
                  <div className="pace-mini-stat">
                    <span>累计距离 / 海拔</span>
                    <strong>
                      {mask(
                        valid(activePoint?.distance)
                          ? `${(activePoint.distance / 1000).toFixed(2)} km`
                          : "—",
                      )}
                      {valid(activePoint?.altitude) && (
                        <small> · {Math.round(activePoint.altitude)}m</small>
                      )}
                    </strong>
                  </div>
                </div>
              </>
            ) : (
              <div className="pace-empty">本次运动无 GPS 路线点记录。</div>
            )}
          </section>
        )}

        {/* Swim Lengths Section */}
        {isSwim && (
          <section className="pace-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="pace-card-head" style={{ marginBottom: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Waves size={15} style={{ color: "var(--ks-accent-text)" }} />
                <h3 className="pace-card-title">游泳逐趟详情</h3>
              </div>
              <button
                type="button"
                className="ks-btn"
                style={{ height: 28, fontSize: 12, padding: "0 9px" }}
                disabled={swimLoading}
                onClick={onRefreshSwim}
              >
                <RefreshCw size={12} className={swimLoading ? "ks-spin" : ""} /> 更新
              </button>
            </div>

            {swimLoading ? (
              <div className="pace-empty">正在读取逐趟游泳记录…</div>
            ) : swimError ? (
              <div className="pace-empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                <div>{swimError}</div>
                <button type="button" className="ks-btn" onClick={onRefreshSwim}>
                  重试
                </button>
              </div>
            ) : swim && swim.lengthCount > 0 ? (
              <>
                <div className="pace-four-mini ks-tnum">
                  <div className="pace-mini-stat">
                    <span>总趟数</span>
                    <strong>
                      {swim.lengthCount}
                      <small> 趟</small>
                    </strong>
                  </div>
                  <div className="pace-mini-stat">
                    <span>平均单趟</span>
                    <strong>
                      {mask(valueText(swim.avgSecondsPerLength, 1))}
                      <small> 秒</small>
                    </strong>
                  </div>
                  <div className="pace-mini-stat">
                    <span>总划水</span>
                    <strong>
                      {mask(valid(swim.totalStrokes) ? valueText(swim.totalStrokes) : "—")}
                      <small> 次</small>
                    </strong>
                  </div>
                  <div className="pace-mini-stat">
                    <span>均划水/趟</span>
                    <strong>
                      {mask(
                        valid(swim.avgStrokesPerLength)
                          ? valueText(swim.avgStrokesPerLength, 1)
                          : "—",
                      )}
                      <small> 次</small>
                    </strong>
                  </div>
                </div>

                {Object.keys(swim.strokeTypes ?? {}).length > 0 && (
                  <div className="ks-sync-muted" style={{ fontSize: 12 }}>
                    泳姿分布：
                    {Object.entries(swim.strokeTypes)
                      .map(([type, count]) => `${STROKE_NAMES[type] ?? type} ${count} 趟`)
                      .join(" · ")}
                  </div>
                )}

                <div className="pace-swim-bars" aria-label="逐趟耗时">
                  {(() => {
                    const maxSec = Math.max(10, ...swim.lengths.map((item) => item.seconds));
                    return swim.lengths.map((item) => {
                      const h = Math.max(8, Math.round((item.seconds / maxSec) * 58));
                      const tip = `第 ${item.index} 趟 · ${valueText(item.seconds, 1)} 秒${
                        valid(item.strokeCount) ? ` · ${item.strokeCount} 次划水` : ""
                      }${item.strokeType ? ` · ${STROKE_NAMES[item.strokeType] ?? item.strokeType}` : ""}`;
                      return <i key={item.index} style={{ height: h }} title={tip} />;
                    });
                  })()}
                </div>
              </>
            ) : (
              <div className="pace-empty">这次游泳暂未记录逐趟明细。</div>
            )}
          </section>
        )}

        {/* Heart Rate Zones */}
        {zones.length > 0 && (
          <section className="pace-card">
            <h3 className="pace-card-title" style={{ marginBottom: 10 }}>
              心率区间
            </h3>
            <div className="pace-zone-bar" style={{ marginBottom: 12 }}>
              {zones.map((z) => (
                <i
                  key={z.key}
                  style={{ width: `${((z.secs as number) / zoneTotal) * 100}%`, background: z.color }}
                  title={`${z.label} ${valueText((z.secs as number) / 60, 1)} 分钟`}
                />
              ))}
            </div>
            <div className="pace-four-mini ks-tnum">
              {zones.map((z) => (
                <div key={z.key} className="pace-mini-stat">
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <i
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 99,
                        background: z.color,
                        display: "inline-block",
                      }}
                    />
                    {z.label}
                  </span>
                  <strong>
                    {mask(valueText((z.secs as number) / 60, 1))}
                    <small> 分</small>
                  </strong>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Notes */}
        {workout.notes && (
          <section className="pace-card">
            <h3 className="pace-card-title" style={{ marginBottom: 6 }}>
              备注
            </h3>
            <p style={{ margin: 0, fontSize: 13, color: "var(--ks-text-2)", lineHeight: 1.6 }}>
              {workout.notes}
            </p>
          </section>
        )}
      </div>
    </FocusSheet>
  );
}
