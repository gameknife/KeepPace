import { useMemo } from "react";
import { ArrowRight, Calendar, LayoutGrid, List, MapPin } from "lucide-react";
import {
  weeklyAzmProgress,
  workoutDisplay,
  workoutTypeLabel,
} from "../../public/assistant.js";
import type { HealthDashboard, HealthDay, WorkoutRecord } from "../types";
import {
  dateLabel,
  fmtClock,
  HR_ZONE_META,
  paceText,
  secondsText,
  sumPresent,
  valid,
  valueText,
  weekdayShort,
} from "../utils/format";

export interface WorkoutsViewProps {
  dashboard: HealthDashboard;
  periodDays: HealthDay[];
  selectedDate: string;
  selectedDay: HealthDay;
  workoutFilter: string;
  onlyGps: boolean;
  onlyDay: boolean;
  layout: "cards" | "table";
  privacyMasked: boolean;
  onChangeFilter: (v: string) => void;
  onToggleOnlyGps: () => void;
  onToggleOnlyDay: () => void;
  onChangeLayout: (v: "cards" | "table") => void;
  onOpenWorkout: (w: WorkoutRecord) => void;
}

interface AzmWeekly {
  weekStart: string;
  weekEnd: string;
  total: number;
  fatBurn: number;
  cardio: number;
  peak: number;
  goal: number;
  percent: number;
  reached: boolean;
  daily: Array<{ date: string; azm: number | null }>;
}

function ZoneMiniBar({ zones }: { zones?: Record<string, number | null> }) {
  if (!zones) return null;
  const entries = HR_ZONE_META.map((z) => ({
    ...z,
    val: zones[z.workoutKey],
  })).filter((z) => valid(z.val) && z.val > 0);
  const total = entries.reduce((sum, z) => sum + (z.val as number), 0);
  if (!total) return null;
  return (
    <div className="pace-zone-bar" aria-label="心率区间分布">
      {entries.map((z) => (
        <i
          key={z.key}
          style={{ width: `${((z.val as number) / total) * 100}%`, background: z.color }}
          title={`${z.label} ${valueText((z.val as number) / 60, 1)} 分钟`}
        />
      ))}
    </div>
  );
}

export function WorkoutsView({
  dashboard,
  periodDays,
  selectedDate,
  selectedDay,
  workoutFilter,
  onlyGps,
  onlyDay,
  layout,
  privacyMasked,
  onChangeFilter,
  onToggleOnlyGps,
  onToggleOnlyDay,
  onChangeLayout,
  onOpenWorkout,
}: WorkoutsViewProps) {
  const mask = (v: string, placeholder = "••") => (privacyMasked ? placeholder : v);

  const periodRecords = useMemo(() => {
    if (!periodDays.length) return dashboard.workouts;
    const start = periodDays[0].date;
    const end = periodDays.at(-1)!.date;
    return dashboard.workouts.filter((w) => w.date >= start && w.date <= end);
  }, [dashboard.workouts, periodDays]);

  const types = useMemo(
    () => Array.from(new Set(periodRecords.map((w) => w.type))),
    [periodRecords],
  );

  const hasRoute = (w: WorkoutRecord) =>
    w.hasGps === true || dashboard.cachedRouteIds.includes(w.id);

  const filtered = useMemo(() => {
    return periodRecords.filter(
      (w) =>
        (workoutFilter === "all" || w.type === workoutFilter) &&
        (!onlyDay || w.date === selectedDate) &&
        (!onlyGps || hasRoute(w)),
    );
  }, [periodRecords, workoutFilter, onlyDay, onlyGps, selectedDate, dashboard.cachedRouteIds]);

  const activeTotal = sumPresent(filtered.map((w) => w.activeSeconds));
  const distanceTotal = sumPresent(filtered.map((w) => w.distanceKm));
  const caloriesTotal = sumPresent(filtered.map((w) => w.calories));
  const gpsTotal = filtered.filter(hasRoute).length;

  const weekly = useMemo(
    () =>
      weeklyAzmProgress(
        dashboard.days,
        selectedDate,
        dashboard.preferences.azmWeeklyGoal ?? 150,
      ) as AzmWeekly | null,
    [dashboard.days, selectedDate, dashboard.preferences.azmWeeklyGoal],
  );

  const hasDayActivity =
    [
      selectedDay.distanceKm,
      selectedDay.totalCalories,
      selectedDay.activeCalories,
      selectedDay.azm,
      selectedDay.activeMinutesMvpa,
    ].some(valid) ||
    Boolean(selectedDay.hrZoneSeconds && Object.keys(selectedDay.hrZoneSeconds).length);

  const dayZones = HR_ZONE_META.map((z) => ({
    ...z,
    secs: selectedDay.hrZoneSeconds?.[z.key],
    bounds: selectedDay.hrZoneBounds?.[z.key],
  })).filter((z) => valid(z.secs) && z.secs > 0);
  const dayZoneTotal = dayZones.reduce((sum, z) => sum + (z.secs as number), 0);

  return (
    <>
      {/* Aerobic Intensity (AZM) & All-Day Activity Cards */}
      {(weekly || hasDayActivity) && (
        <section className="pace-two-col" aria-label="有氧强度与全天活动">
          {weekly && (
            <article className="pace-card">
              <div className="pace-card-head">
                <div>
                  <h2 className="pace-card-title">本周有氧活跃区间</h2>
                  <div className="ks-sync-muted">
                    {dateLabel(weekly.weekStart)} – {dateLabel(weekly.weekEnd)} · 目标 {weekly.goal}{" "}
                    分钟
                  </div>
                </div>
                <span className={`ks-sync-badge ${weekly.reached ? "is-ok" : ""}`}>
                  {weekly.reached ? "本周已达标" : `${weekly.percent}%`}
                </span>
              </div>

              <div className="pace-azm-hero ks-tnum">
                <div className="pace-metric-val" style={{ marginTop: 0 }}>
                  {mask(valueText(weekly.total))}
                  <small>分钟</small>
                </div>
                <div className="pace-azm-breakdown ks-sync-muted">
                  <span>燃脂 {mask(String(weekly.fatBurn))}</span>
                  <span>有氧 {mask(String(weekly.cardio))}</span>
                  <span>峰值 {mask(String(weekly.peak))}</span>
                </div>
              </div>

              <div className="pace-progress-track">
                <div className="pace-progress-fill" style={{ width: `${weekly.percent}%` }} />
              </div>

              <div className="pace-azm-bars ks-tnum" aria-label="本周每日活跃区间分钟数">
                {(() => {
                  const max = Math.max(30, ...weekly.daily.map((d) => d.azm ?? 0));
                  return weekly.daily.map((d) => {
                    const h = valid(d.azm) ? Math.max(4, Math.round((d.azm / max) * 46)) : 2;
                    return (
                      <div
                        key={d.date}
                        className={`pace-azm-col ${d.date === selectedDate ? "is-selected" : ""}`}
                        title={`${d.date}：${valid(d.azm) ? `${d.azm} 分钟` : "无记录"}`}
                      >
                        <span className="pace-azm-val">
                          {!privacyMasked && valid(d.azm) && d.azm > 0 ? d.azm : ""}
                        </span>
                        <i style={{ height: h, opacity: valid(d.azm) ? 1 : 0.22 }} />
                        <em>{weekdayShort(d.date)}</em>
                      </div>
                    );
                  });
                })()}
              </div>
            </article>
          )}

          {hasDayActivity && (
            <article className="pace-card">
              <div className="pace-card-head">
                <div>
                  <h2 className="pace-card-title">{dateLabel(selectedDate)} 全天活动</h2>
                  <div className="ks-sync-muted">包含日常步行与锻炼在内的全天汇总</div>
                </div>
              </div>

              <div className="pace-four-mini ks-tnum">
                <div className="pace-mini-stat">
                  <span>全天距离</span>
                  <strong>
                    {mask(valid(selectedDay.distanceKm) ? valueText(selectedDay.distanceKm, 2) : "—")}
                    <small> km</small>
                  </strong>
                </div>
                <div className="pace-mini-stat">
                  <span>活动消耗</span>
                  <strong>
                    {mask(
                      valid(selectedDay.activeCalories) ? valueText(selectedDay.activeCalories) : "—",
                    )}
                    <small> kcal</small>
                  </strong>
                </div>
                <div className="pace-mini-stat">
                  <span>总消耗</span>
                  <strong>
                    {mask(
                      valid(selectedDay.totalCalories) ? valueText(selectedDay.totalCalories) : "—",
                    )}
                    <small> kcal</small>
                  </strong>
                </div>
                <div className="pace-mini-stat">
                  <span>中高强度</span>
                  <strong>
                    {mask(
                      valid(selectedDay.activeMinutesMvpa)
                        ? valueText(selectedDay.activeMinutesMvpa)
                        : "—",
                    )}
                    <small> 分钟</small>
                  </strong>
                </div>
              </div>

              {dayZoneTotal > 0 && (
                <div style={{ marginTop: 14 }}>
                  <div className="pace-zone-bar" aria-label="全天心率区间">
                    {dayZones.map((z) => (
                      <i
                        key={z.key}
                        style={{
                          width: `${((z.secs as number) / dayZoneTotal) * 100}%`,
                          background: z.color,
                        }}
                        title={`${z.label} ${valueText((z.secs as number) / 60, 0)} 分钟`}
                      />
                    ))}
                  </div>
                  <div className="pace-zone-legend ks-tnum">
                    {dayZones.map((z) => (
                      <span key={z.key}>
                        <i style={{ background: z.color }} />
                        {z.label} <strong>{mask(valueText((z.secs as number) / 60, 0))}分</strong>
                        {z.bounds && (
                          <small className="ks-sync-muted">
                            ({z.bounds[0]}–{z.bounds[1]})
                          </small>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </article>
          )}
        </section>
      )}

      {/* Workouts Summary, Filters & List/Table */}
      <section className="pace-card">
        <div className="pace-workout-totals ks-tnum">
          <div>
            <span>运动次数</span>
            <strong>
              {filtered.length}
              <small> 次</small>
            </strong>
          </div>
          <div>
            <span>运动时长</span>
            <strong>
              {mask(activeTotal === null ? "—" : valueText(activeTotal / 60, 1))}
              <small> 分钟</small>
            </strong>
          </div>
          <div>
            <span>总距离</span>
            <strong>
              {mask(valueText(distanceTotal, 2))}
              <small> km</small>
            </strong>
          </div>
          <div>
            <span>消耗热量</span>
            <strong>
              {mask(valueText(caloriesTotal))}
              <small> kcal</small>
            </strong>
          </div>
          <div>
            <span>GPS 路线</span>
            <strong>
              {gpsTotal}
              <small> 条</small>
            </strong>
          </div>
        </div>

        <div className="pace-workout-filters">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <select
              className="ks-input"
              style={{ width: "auto", height: 32, fontSize: 12 }}
              aria-label="筛选锻炼类型"
              value={workoutFilter}
              onChange={(e) => onChangeFilter(e.target.value)}
            >
              <option value="all">全部类型</option>
              {types.map((t) => (
                <option key={t} value={t}>
                  {workoutTypeLabel(t, periodRecords)}
                </option>
              ))}
            </select>

            <button
              type="button"
              className={`ks-btn ${onlyGps ? "ks-btn-primary" : ""}`}
              style={{ height: 32, fontSize: 12 }}
              onClick={onToggleOnlyGps}
            >
              <MapPin size={13} /> 仅看路线
            </button>

            <button
              type="button"
              className={`ks-btn ${onlyDay ? "ks-btn-primary" : ""}`}
              style={{ height: 32, fontSize: 12 }}
              onClick={onToggleOnlyDay}
            >
              <Calendar size={13} /> 仅看 {dateLabel(selectedDate)}
            </button>
          </div>

          <div className="ks-seg" role="group" aria-label="显示方式">
            <button
              type="button"
              className={`ks-seg-btn ${layout === "cards" ? "is-active" : ""}`}
              style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
              onClick={() => onChangeLayout("cards")}
            >
              <LayoutGrid size={12} /> 卡片
            </button>
            <button
              type="button"
              className={`ks-seg-btn ${layout === "table" ? "is-active" : ""}`}
              style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
              onClick={() => onChangeLayout("table")}
            >
              <List size={12} /> 列表
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="pace-empty">这段时间没有这类锻炼记录。</div>
        ) : layout === "cards" ? (
          <div className="pace-workout-cards-grid">
            {filtered.map((w) => {
              const disp = workoutDisplay(w) as { title: string; category: string };
              const routeFlag = hasRoute(w);
              const metrics: Array<[string, string]> = [];
              if (valid(w.distanceKm) && w.distanceKm > 0) {
                metrics.push(["距离", `${mask(valueText(w.distanceKm, 2))} km`]);
              }
              metrics.push(["时长", secondsText(w.activeSeconds ?? w.elapsedSeconds)]);
              if (valid(w.averagePaceSecondsPerKm) && w.averagePaceSecondsPerKm > 0) {
                metrics.push(["配速", mask(paceText(w.averagePaceSecondsPerKm))]);
              }
              if (valid(w.averageHeartRate)) {
                metrics.push(["心率", `${mask(valueText(w.averageHeartRate))} bpm`]);
              }
              if (valid(w.calories)) {
                metrics.push(["热量", `${mask(valueText(w.calories))} kcal`]);
              }

              return (
                <button
                  key={w.id}
                  type="button"
                  className="pace-workout-card"
                  onClick={() => onOpenWorkout(w)}
                >
                  <div className="pace-workout-card-top">
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 14 }}>{disp.title}</strong>
                      {disp.category && <span className="ks-sync-badge">{disp.category}</span>}
                      {routeFlag && (
                        <span className="pace-gps-badge">
                          <MapPin size={10} /> 路线
                        </span>
                      )}
                    </div>
                    <span className="ks-sync-muted ks-mono" style={{ fontSize: 11 }}>
                      {dateLabel(w.date)} · {fmtClock(w.start)}–{fmtClock(w.end)}
                    </span>
                  </div>

                  <div className="pace-workout-card-metrics ks-tnum">
                    {metrics.slice(0, 4).map(([label, val]) => (
                      <div key={label}>
                        <span>{label}</span>
                        <strong>{val}</strong>
                      </div>
                    ))}
                  </div>

                  <ZoneMiniBar zones={w.heartRateZones} />
                  {w.notes && <p className="pace-workout-note">{w.notes}</p>}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="pace-table-scroll">
            <table className="pace-table ks-tnum">
              <thead>
                <tr>
                  <th>时间</th>
                  <th>锻炼</th>
                  <th>有效时长</th>
                  <th>距离</th>
                  <th>平均配速</th>
                  <th>热量</th>
                  <th>平均心率</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((w) => {
                  const disp = workoutDisplay(w) as { title: string; category: string };
                  const routeFlag = hasRoute(w);
                  return (
                    <tr key={w.id}>
                      <td>
                        <div>{dateLabel(w.date)}</div>
                        <small className="ks-sync-muted ks-mono">{fmtClock(w.start)}</small>
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <strong>{disp.title}</strong>
                          {routeFlag && <span className="pace-gps-badge">路线</span>}
                        </div>
                        {disp.category && <small className="ks-sync-muted">{disp.category}</small>}
                      </td>
                      <td>{secondsText(w.activeSeconds ?? w.elapsedSeconds)}</td>
                      <td>{mask(valid(w.distanceKm) ? `${valueText(w.distanceKm, 2)} km` : "—")}</td>
                      <td>{mask(paceText(w.averagePaceSecondsPerKm))}</td>
                      <td>{mask(valid(w.calories) ? `${valueText(w.calories)} kcal` : "—")}</td>
                      <td>
                        {mask(
                          valid(w.averageHeartRate) ? `${valueText(w.averageHeartRate)} bpm` : "—",
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="pace-link-btn"
                          onClick={() => onOpenWorkout(w)}
                        >
                          详情 <ArrowRight size={12} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
