import { useState } from "react";
import { ArrowRight, Calendar, X } from "lucide-react";
import { FocusSheet } from "@keep-suite/ui";
import type { HealthDay, RangeChoice } from "../types";
import {
  dateLabel,
  MAX_RANGE_DAYS,
  RANGE_PRESETS,
  valid,
  weekdayShort,
} from "../utils/format";

export interface RangeToolbarProps {
  rangeChoice: RangeChoice;
  customDays: number;
  showDateStrip?: boolean;
  days?: HealthDay[];
  selectedDate: string;
  latestDate: string;
  today: string;
  isMobile: boolean;
  onSelectRange: (choice: RangeChoice) => void;
  onApplyCustomDays: (days: number) => void;
  onSelectDate: (date: string) => void;
}

export function RangeToolbar({
  rangeChoice,
  customDays,
  showDateStrip = false,
  days = [],
  selectedDate,
  latestDate,
  today,
  isMobile,
  onSelectRange,
  onApplyCustomDays,
  onSelectDate,
}: RangeToolbarProps) {
  const [customOpen, setCustomOpen] = useState(false);
  const [draft, setDraft] = useState(String(customDays));
  const isPastDay = selectedDate !== latestDate;
  const stripDays = days.slice(isMobile ? -6 : -7);

  return (
    <>
      <section className="pace-range-toolbar">
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Calendar size={14} style={{ color: "var(--ks-accent-text)" }} />
          {showDateStrip ? (
            <>
              <strong style={{ fontSize: 13.5 }}>{dateLabel(selectedDate)}</strong>
              <span className="ks-sync-muted">
                {selectedDate === today ? "今天" : `周${weekdayShort(selectedDate)}`}
              </span>
            </>
          ) : (
            <strong style={{ fontSize: 13 }}>时间范围</strong>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div className="ks-seg" role="group" aria-label="显示时间范围">
            {RANGE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`ks-seg-btn ${rangeChoice === preset ? "is-active" : ""}`}
                onClick={() => onSelectRange(preset)}
              >
                {preset} 天
              </button>
            ))}
            <button
              type="button"
              className={`ks-seg-btn ${rangeChoice === "custom" ? "is-active" : ""}`}
              onClick={() => {
                setDraft(String(customDays));
                setCustomOpen(true);
              }}
            >
              {rangeChoice === "custom" ? `自定义 · ${customDays} 天` : "自定义"}
            </button>
          </div>

          {showDateStrip && isPastDay && (
            <button
              type="button"
              className="ks-btn"
              style={{ height: 30, fontSize: 11.5, padding: "0 10px" }}
              onClick={() => onSelectDate(latestDate)}
            >
              回到最新 <ArrowRight size={12} />
            </button>
          )}
        </div>
      </section>

      {showDateStrip && stripDays.length > 0 && (
        <div className={isMobile ? "pace-mobile-days" : "pace-day-strip"} aria-label="选择日期">
          {stripDays.map((day) => {
            const active = day.date === selectedDate;
            const hasData = valid(day.steps) || valid(day.sleep);
            return (
              <button
                key={day.date}
                type="button"
                className={`pace-day-pill ${active ? "is-active" : ""}`}
                aria-pressed={active}
                onClick={() => onSelectDate(day.date)}
              >
                <span className="pace-day-label">
                  {day.date === today ? "今天" : isMobile ? weekdayShort(day.date) : `周${weekdayShort(day.date)}`}
                </span>
                <strong className="pace-day-num ks-tnum">{Number(day.date.slice(8))}</strong>
                <span className={`pace-day-dot ${hasData ? "has-data" : ""}`} />
              </button>
            );
          })}
        </div>
      )}

      <FocusSheet
        open={customOpen}
        onClose={() => setCustomOpen(false)}
        variant={isMobile ? "bottom" : "modal"}
        maxWidth={400}
      >
        <form
          style={{ padding: isMobile ? 0 : 20, display: "flex", flexDirection: "column", gap: 14 }}
          onSubmit={(e) => {
            e.preventDefault();
            const n = Math.round(Number(draft));
            if (Number.isInteger(n) && n >= 1 && n <= MAX_RANGE_DAYS) {
              onApplyCustomDays(n);
              setCustomOpen(false);
            }
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div className="ks-sync-title" style={{ fontSize: 15 }}>
              自定义时间范围
            </div>
            <button type="button" className="ks-tool-btn" onClick={() => setCustomOpen(false)} aria-label="关闭">
              <X size={16} />
            </button>
          </div>
          <div className="ks-field">
            <label>最近多少天（1–{MAX_RANGE_DAYS} 天）</label>
            <input
              type="number"
              className="ks-input"
              min={1}
              max={MAX_RANGE_DAYS}
              step={1}
              required
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <span className="ks-sync-muted">超过 90 天且本地未覆盖时，将自动在后台补拉历史数据</span>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button type="button" className="ks-btn" onClick={() => setCustomOpen(false)}>
              取消
            </button>
            <button type="submit" className="ks-btn ks-btn-primary">
              应用范围
            </button>
          </div>
        </form>
      </FocusSheet>
    </>
  );
}
