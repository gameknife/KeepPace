import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import {
  SUITE_PALETTE_OPTIONS,
  type SuiteAppearance,
  type SuitePalette,
  type ThemeMode,
} from "@keep-suite/tokens";
import { CosSyncPanel, FocusSheet, type CosSyncController } from "@keep-suite/ui";
import type { HealthPreferences, MapTone, MetricKey } from "../types";
import { METRIC_INFO } from "../utils/format";

export interface SettingsModalProps {
  open: boolean;
  initialCategory?: "display" | "sync" | "health";
  isMobile: boolean;
  appearance: SuiteAppearance;
  preferences: HealthPreferences;
  mapTone: MapTone;
  connectedFitbit: boolean;
  sync: CosSyncController;
  onChangeAppearance: (next: SuiteAppearance) => void;
  onSavePreferences: (prefs: HealthPreferences, mapTone: MapTone) => Promise<void>;
  onExportJson: () => void;
  onConnectFitbit: () => void;
  onClose: () => void;
}

const ALL_METRICS: MetricKey[] = ["steps", "sleep", "rhr", "hrv"];

export function SettingsModal({
  open,
  initialCategory = "display",
  isMobile,
  appearance,
  preferences,
  mapTone,
  connectedFitbit,
  sync,
  onChangeAppearance,
  onSavePreferences,
  onExportJson,
  onConnectFitbit,
  onClose,
}: SettingsModalProps) {
  const [cat, setCat] = useState(initialCategory);
  const [stepsGoal, setStepsGoal] = useState(preferences.stepsGoal);
  const [sleepHours, setSleepHours] = useState(Number((preferences.sleepGoal / 60).toFixed(2)));
  const [weightGoal, setWeightGoal] = useState(
    preferences.weightGoal ? String(preferences.weightGoal) : "",
  );
  const [azmGoal, setAzmGoal] = useState(preferences.azmWeeklyGoal);
  const [visibleMetrics, setVisibleMetrics] = useState<string[]>(preferences.visibleMetrics);
  const [tone, setTone] = useState<MapTone>(mapTone);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setCat(initialCategory);
    setStepsGoal(preferences.stepsGoal);
    setSleepHours(Number((preferences.sleepGoal / 60).toFixed(2)));
    setWeightGoal(preferences.weightGoal ? String(preferences.weightGoal) : "");
    setAzmGoal(preferences.azmWeeklyGoal);
    setVisibleMetrics(preferences.visibleMetrics?.length ? preferences.visibleMetrics : ALL_METRICS);
    setTone(mapTone);
    setError("");
  }, [open, initialCategory, preferences, mapTone]);

  if (!open) return null;

  const toggleMetric = (key: string) => {
    setVisibleMetrics((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleSaveHealth = async () => {
    if (visibleMetrics.length === 0) {
      setError("请至少选择一张首页指标卡片。");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSavePreferences(
        {
          stepsGoal: Math.max(1000, Math.round(stepsGoal)),
          sleepGoal: Math.max(180, Math.round(sleepHours * 60)),
          weightGoal: weightGoal.trim() ? Number(weightGoal) : null,
          azmWeeklyGoal: Math.max(10, Math.round(azmGoal)),
          visibleMetrics,
        },
        tone,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FocusSheet
      open={open}
      onClose={onClose}
      variant={isMobile ? "bottom" : "modal"}
      maxWidth={780}
    >
      <div
        style={{
          padding: isMobile ? "0 0 12px" : "14px 20px",
          borderBottom: "1px solid var(--ks-border)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <div>
          <div className="ks-sync-title" style={{ fontSize: 15 }}>
            偏好与数据 · 知律 KeepPace
          </div>
          <div className="ks-sync-muted">知系共享主题、独立 COS 同步通道与健康目标配置</div>
        </div>
        <button type="button" className="ks-tool-btn" onClick={onClose} aria-label="关闭">
          <X size={17} />
        </button>
      </div>

      <div
        style={{
          display: isMobile ? "flex" : "grid",
          flexDirection: isMobile ? "column" : undefined,
          gridTemplateColumns: isMobile ? undefined : "172px minmax(0, 1fr)",
          height: isMobile ? "auto" : 540,
          minHeight: 0,
        }}
      >
        <aside
          style={{
            padding: isMobile ? "10px 0" : 12,
            background: isMobile ? "transparent" : "var(--ks-surface-subtle)",
            borderRight: isMobile ? "none" : "1px solid var(--ks-border)",
            display: "flex",
            flexDirection: isMobile ? "row" : "column",
            gap: 6,
            overflowX: isMobile ? "auto" : undefined,
          }}
        >
          {(
            [
              ["display", "外观与主题", "纸白/夜色与色板"],
              ["sync", "COS 云同步", "桌面与手机同步"],
              ["health", "目标与数据", "指标/导出/Fitbit"],
            ] as const
          ).map(([k, title, sub]) => (
            <button
              key={k}
              type="button"
              onClick={() => setCat(k)}
              style={{
                textAlign: "left",
                padding: isMobile ? "7px 12px" : "9px 11px",
                borderRadius: 10,
                border: 0,
                background: cat === k ? "var(--ks-accent-soft)" : "transparent",
                color: cat === k ? "var(--ks-accent-text)" : "var(--ks-text-2)",
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 650 }}>{title}</div>
              {!isMobile && <div style={{ fontSize: 10.5, opacity: 0.72 }}>{sub}</div>}
            </button>
          ))}
        </aside>

        <div
          style={{
            padding: isMobile ? "8px 0 4px" : "18px 20px",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          {cat === "display" && (
            <>
              <div className="ks-sync-card">
                <div className="ks-sync-title">明暗模式</div>
                <div className="ks-seg">
                  {(
                    [
                      ["light", "浅色 · 纸白"],
                      ["dark", "深色 · 夜色"],
                      ["system", "跟随系统"],
                    ] as Array<[ThemeMode, string]>
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      className={`ks-seg-btn ${appearance.themeMode === mode ? "is-active" : ""}`}
                      onClick={() => onChangeAppearance({ ...appearance, themeMode: mode })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ks-sync-card">
                <div className="ks-sync-title">知系色彩主题（知律默认：森系苔绿）</div>
                <div className="ks-sync-grid">
                  {SUITE_PALETTE_OPTIONS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        onChangeAppearance({ ...appearance, palette: p.id as SuitePalette })
                      }
                      style={{
                        padding: "11px 12px",
                        borderRadius: 12,
                        background:
                          appearance.palette === p.id ? "var(--ks-accent-soft)" : "var(--ks-surface)",
                        border: `1.5px solid ${
                          appearance.palette === p.id ? "var(--ks-accent)" : "var(--ks-border)"
                        }`,
                        textAlign: "left",
                        cursor: "pointer",
                        color: "inherit",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 3 }}>
                        <span
                          style={{
                            width: 12,
                            height: 12,
                            borderRadius: 999,
                            background: p.swatch,
                          }}
                        />
                        <span style={{ fontSize: 12.5, fontWeight: 700 }}>{p.label}</span>
                      </div>
                      <div className="ks-sync-muted">{p.description}</div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {cat === "sync" && (
            <CosSyncPanel
              appId="keeppace"
              sync={sync}
              payloadSummary="health.sqlite（每日指标、睡眠、运动、缓存 GPS 轨迹/泳道、生活手记与目标偏好）"
              excludeSummary=".private/ghealth/（Google OAuth client_secret 与 Refresh Token 严格隔离在桌面主机，绝不上传）"
            />
          )}

          {cat === "health" && (
            <>
              <div className="ks-sync-card">
                <div className="ks-sync-title">日常健康目标</div>
                <div className="ks-sync-grid">
                  <div className="ks-field">
                    <label>每日步数目标</label>
                    <input
                      type="number"
                      min={1000}
                      max={100000}
                      step={100}
                      className="ks-input"
                      value={stepsGoal}
                      onChange={(e) => setStepsGoal(Number(e.target.value) || 10000)}
                    />
                  </div>
                  <div className="ks-field">
                    <label>每晚主睡眠目标（小时）</label>
                    <input
                      type="number"
                      min={3}
                      max={12}
                      step={0.25}
                      className="ks-input"
                      value={sleepHours}
                      onChange={(e) => setSleepHours(Number(e.target.value) || 8)}
                    />
                  </div>
                  <div className="ks-field">
                    <label>目标体重（kg，选填）</label>
                    <input
                      type="number"
                      min={25}
                      max={300}
                      step={0.1}
                      className="ks-input"
                      value={weightGoal}
                      onChange={(e) => setWeightGoal(e.target.value)}
                      placeholder="留空不设定"
                    />
                  </div>
                  <div className="ks-field">
                    <label>每周活跃区间分钟 (AZM)</label>
                    <input
                      type="number"
                      min={10}
                      max={2000}
                      step={10}
                      className="ks-input"
                      value={azmGoal}
                      onChange={(e) => setAzmGoal(Number(e.target.value) || 150)}
                    />
                  </div>
                </div>

                <div className="ks-field">
                  <label>首页显示指标（至少保留 1 项）</label>
                  <div className="pace-tag-row">
                    {ALL_METRICS.map((k) => {
                      const active = visibleMetrics.includes(k);
                      return (
                        <button
                          key={k}
                          type="button"
                          className={`pace-tag-btn ${active ? "is-active" : ""}`}
                          onClick={() => toggleMetric(k)}
                        >
                          {active ? "✓ " : ""}
                          {METRIC_INFO[k].name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="ks-field">
                  <label>运动轨迹地图滤镜</label>
                  <div className="ks-seg">
                    {(
                      [
                        ["sage", "森系"],
                        ["minimal", "素雅"],
                        ["night", "暗夜"],
                        ["original", "原色"],
                      ] as Array<[MapTone, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className={`ks-seg-btn ${tone === id ? "is-active" : ""}`}
                        onClick={() => setTone(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {error && <div style={{ fontSize: 12, color: "var(--ks-warn-text)" }}>{error}</div>}

                <div>
                  <button
                    type="button"
                    className="ks-btn ks-btn-primary"
                    disabled={saving}
                    onClick={() => void handleSaveHealth()}
                  >
                    {saving ? "保存中…" : "保存目标设置"}
                  </button>
                </div>
              </div>

              <div className="ks-sync-card">
                <div className="ks-sync-row">
                  <div>
                    <div className="ks-sync-title">本机数据导出与连接</div>
                    <div className="ks-sync-muted">
                      {connectedFitbit
                        ? "已连接本机 Google Health 凭据；拉取最新数据后自动通过 keeppace-sync 同步到手机"
                        : "仅需在主力桌面电脑完成一次只读授权，手机端无需配置 Google OAuth"}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" className="ks-btn" onClick={onExportJson}>
                      <Download size={13} /> 导出当前范围 JSON
                    </button>
                    {!isMobile && (
                      <button type="button" className="ks-btn" onClick={onConnectFitbit}>
                        {connectedFitbit ? "重新授权 Fitbit" : "连接 Google Health"}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <details className="ks-sync-card">
                <summary
                  className="ks-sync-title"
                  style={{ cursor: "pointer", listStyle: "none", display: "flex", justifyContent: "space-between" }}
                >
                  <span>数据口径与隐私说明</span>
                  <span className="ks-sync-muted" style={{ fontWeight: 500 }}>
                    展开阅读
                  </span>
                </summary>
                <p
                  className="ks-sync-muted"
                  style={{ margin: "6px 0 0", lineHeight: 1.65, fontSize: 12 }}
                >
                  所有健康记录、笔记与授权凭据均保存在本机；仅在你主动配置 COS
                  云同步后，才会在本地端到端加密后同步 health.sqlite，Google OAuth
                  凭据绝不上传。日期按 UTC+8
                  归属；主睡眠按醒来日期统计且不含小睡；未采集日期留空不按零计算；单点配速按前 20
                  秒窗口估算。全部内容仅作个人生活参考，不构成医疗诊断。
                </p>
              </details>
            </>
          )}
        </div>
      </div>
    </FocusSheet>
  );
}
