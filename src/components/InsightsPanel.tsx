import { ArrowRight, Footprints, Heart, Moon, NotebookPen, Scale, Activity } from "lucide-react";
import type { CSSProperties } from "react";
import { assistantSignals, periodRecap } from "../../public/assistant.js";
import type { HealthDashboard, HealthDay } from "../types";

export interface InsightsPanelProps {
  dashboard: HealthDashboard;
  periodDays: HealthDay[];
  selectedDate: string;
  onOpenShare: () => void;
}

interface SignalItem {
  tone: string;
  icon: string;
  title: string;
  body: string;
}

interface RecapData {
  label: string;
  span: string;
  workoutCount: number;
  gpsCount: number;
}

/** Each signal borrows the colour of the metric it talks about. */
const SIGNAL_COLOR_MAP: Record<string, string> = {
  steps: "var(--pace-metric-steps)",
  moon: "var(--pace-metric-sleep)",
  note: "var(--pace-metric-steps)",
  scale: "var(--pace-metric-rhr)",
  workout: "var(--pace-metric-hrv)",
  heart: "var(--pace-metric-rhr)",
};

const SIGNAL_ICON_MAP: Record<string, typeof Footprints> = {
  steps: Footprints,
  moon: Moon,
  note: NotebookPen,
  scale: Scale,
  workout: Activity,
  heart: Heart,
};

export function InsightsPanel({
  dashboard,
  periodDays,
  selectedDate,
  onOpenShare,
}: InsightsPanelProps) {
  const signals = assistantSignals(dashboard, periodDays, selectedDate) as SignalItem[];
  const recap = periodRecap(dashboard, periodDays) as RecapData | null;

  return (
    <aside className="pace-card pace-insights-card" aria-label="近期状态">
      <div className="pace-card-head">
        <h2 className="pace-card-title">近期状态</h2>
        {recap?.span && <span className="pace-card-meta ks-tnum">{recap.span}</span>}
      </div>

      <div className="pace-insights-list">
        {signals.map((item, idx) => {
          const IconComp = SIGNAL_ICON_MAP[item.icon] ?? Heart;
          return (
            <div key={idx} className="pace-insight-item">
              <span
                className="pace-insight-icon"
                style={{ "--pace-metric": SIGNAL_COLOR_MAP[item.icon] ?? "var(--ks-accent)" } as CSSProperties}
              >
                <IconComp size={15} />
              </span>
              <div style={{ minWidth: 0 }}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
            </div>
          );
        })}
      </div>

      {recap && (
        <div className="pace-recap-bar">
          <span className="pace-recap-text">
            {recap.label} · 锻炼 {recap.workoutCount} 次
            {recap.gpsCount ? ` · ${recap.gpsCount} 条路线` : ""}
          </span>
          <button type="button" className="pace-link-btn" onClick={onOpenShare}>
            存成手记 <ArrowRight size={13} />
          </button>
        </div>
      )}
    </aside>
  );
}
