import { useEffect, useRef, useState } from "react";
import { FolderOpen, Save, X } from "lucide-react";
import type { ResolvedTheme } from "@keep-suite/tokens";
import { FocusSheet } from "@keep-suite/ui";
import { isTauriRuntime, paceApi } from "../api";
import type { HealthDay } from "../types";

export interface SharePosterSheetProps {
  open: boolean;
  days: HealthDay[];
  theme: ResolvedTheme;
  isMobile: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function SharePosterSheet({
  open,
  days,
  theme,
  isMobile,
  onClose,
  onToast,
}: SharePosterSheetProps) {
  const [metric, setMetric] = useState<"steps" | "sleep" | "rhr">("steps");
  const [caption, setCaption] = useState("把散步与好睡眠写进日常节律");
  const [savedPath, setSavedPath] = useState("");
  const [saving, setSaving] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const recent = days.slice(-30);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 1080;
    const H = 1350;
    const dark = theme === "dark";

    // Dual-theme Porcelain / Obsidian gradient backdrop
    const grad = ctx.createLinearGradient(0, 0, W, H);
    if (dark) {
      grad.addColorStop(0, "#0b140f");
      grad.addColorStop(0.55, "#101b15");
      grad.addColorStop(1, "#080d0b");
    } else {
      grad.addColorStop(0, "#f5f8f2");
      grad.addColorStop(0.55, "#edf3e8");
      grad.addColorStop(1, "#f9faf6");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Header
    ctx.fillStyle = dark ? "#9ed4a9" : "#326644";
    ctx.font = "600 28px 'Segoe UI', 'Microsoft YaHei', sans-serif";
    ctx.fillText("知律 · KeepPace 阶段手记", 88, 124);

    const metricLabel = metric === "steps" ? "近 30 日步数节律" : metric === "sleep" ? "近 30 日主睡眠" : "近 30 日静息心率";
    ctx.fillStyle = dark ? "#f3f9f4" : "#1c3525";
    ctx.font = "700 62px 'Segoe UI', 'Microsoft YaHei', sans-serif";
    ctx.fillText(metricLabel, 88, 214);

    const vals = recent
      .map((d) => (metric === "steps" ? d.steps : metric === "sleep" ? d.sleep : d.rhr))
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;

    const bigText =
      metric === "steps"
        ? `${Math.round(avg).toLocaleString()} 步/天`
        : metric === "sleep"
        ? `${Math.floor(avg / 60)}h ${Math.round(avg % 60)}m`
        : `${Math.round(avg)} bpm`;
    ctx.fillStyle = dark ? "#79b886" : "#4d8d60";
    ctx.font = "700 84px 'Segoe UI', 'Microsoft YaHei', sans-serif";
    ctx.fillText(bigText, 88, 355);

    // Card area for chart
    ctx.fillStyle = dark ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0.88)";
    ctx.strokeStyle = dark ? "rgba(173,214,184,0.16)" : "rgba(45,74,54,0.12)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(88, 430, W - 176, 560, 28);
    ctx.fill();
    ctx.stroke();

    // Draw trend curve
    if (vals.length >= 2) {
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      const span = Math.max(1, max - min);
      const x0 = 140;
      const x1 = W - 140;
      const y0 = 920;
      const y1 = 510;
      ctx.beginPath();
      vals.forEach((v, i) => {
        const x = x0 + (i / (vals.length - 1)) * (x1 - x0);
        const y = y0 - ((v - min) / span) * (y0 - y1);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = dark ? "#79b886" : "#4d8d60";
      ctx.lineWidth = 8;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
    }

    // Caption & Footer
    ctx.fillStyle = dark ? "#d8e5db" : "#3b5244";
    ctx.font = "500 36px 'Segoe UI', 'Microsoft YaHei', sans-serif";
    ctx.fillText(caption || "循节律而行", 88, 1110);

    ctx.fillStyle = dark ? "#7f9485" : "#768879";
    ctx.font = "500 24px 'Segoe UI', 'Microsoft YaHei', sans-serif";
    const rangeTxt =
      recent.length >= 2
        ? `${recent[0].date} — ${recent[recent.length - 1].date}`
        : new Date().toISOString().slice(0, 10);
    ctx.fillText(`知系 · Keep Suite  |  ${rangeTxt}`, 88, 1255);
  }, [open, metric, caption, theme, recent]);

  const handleSave = async () => {
    if (!canvasRef.current) return;
    setSaving(true);
    try {
      const dataUrl = canvasRef.current.toDataURL("image/png");
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, "");
      const today = recent.at(-1)?.date ?? new Date().toISOString().slice(0, 10);
      const fileName = `KeepPace-${metric}-${today}.png`;
      if (isTauriRuntime()) {
        const [path] = await paceApi.saveShareImage(fileName, base64);
        setSavedPath(path);
        onToast("阶段手记海报已保存");
      } else {
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = fileName;
        a.click();
        onToast("已下载 PNG 海报");
      }
    } catch (e) {
      onToast(`保存失败：${String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <FocusSheet
      open={open}
      onClose={onClose}
      variant={isMobile ? "bottom" : "modal"}
      maxWidth={560}
    >
      <div style={{ padding: isMobile ? 0 : 20, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div className="ks-sync-title" style={{ fontSize: 15 }}>分享阶段手记（1080×1350）</div>
            <div className="ks-sync-muted">自动适配当前{theme === "dark" ? "曜石深色" : "玉瓷浅色"}质感</div>
          </div>
          <button type="button" className="ks-tool-btn" onClick={onClose} aria-label="关闭">
            <X size={17} />
          </button>
        </div>

        <div className="ks-sync-grid">
          <div className="ks-field">
            <label>展示指标</label>
            <select
              className="ks-input"
              value={metric}
              onChange={(e) => setMetric(e.target.value as "steps" | "sleep" | "rhr")}
            >
              <option value="steps">步数</option>
              <option value="sleep">主睡眠</option>
              <option value="rhr">静息心率</option>
            </select>
          </div>
          <div className="ks-field">
            <label>手记题词</label>
            <input
              className="ks-input"
              maxLength={36}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
            />
          </div>
        </div>

        <canvas
          ref={canvasRef}
          width={1080}
          height={1350}
          style={{
            width: "min(100%, 310px)",
            height: "auto",
            margin: "0 auto",
            borderRadius: 14,
            border: "1px solid var(--ks-border)",
          }}
        />

        {savedPath && (
          <div className="ks-sync-muted ks-mono" style={{ wordBreak: "break-all" }}>
            已保存：{savedPath}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          {savedPath && isTauriRuntime() && !isMobile && (
            <button type="button" className="ks-btn" onClick={() => void paceApi.openShareFolder()}>
              <FolderOpen size={14} /> 打开文件夹
            </button>
          )}
          <button type="button" className="ks-btn ks-btn-primary" disabled={saving} onClick={() => void handleSave()}>
            <Save size={14} /> {saving ? "保存中…" : "保存 PNG 海报"}
          </button>
        </div>
      </div>
    </FocusSheet>
  );
}
