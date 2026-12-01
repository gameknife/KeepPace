import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { FocusSheet } from "@keep-suite/ui";
import { TAG_META } from "../../public/assistant.js";
import type { HealthNote } from "../types";
import { dateLabel, weekdayShort } from "../utils/format";

export interface JournalListModalProps {
  open: boolean;
  notes: HealthNote[];
  selectedDate: string;
  isMobile: boolean;
  onEditNote: (date: string) => void;
  onClose: () => void;
}

export function JournalListModal({
  open,
  notes,
  selectedDate,
  isMobile,
  onEditNote,
  onClose,
}: JournalListModalProps) {
  const entries = notes
    .filter((n) => (n.text && n.text.trim()) || n.tags.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <FocusSheet
      open={open}
      onClose={onClose}
      variant={isMobile ? "bottom" : "modal"}
      maxWidth={600}
    >
      <div style={{ padding: isMobile ? 0 : 20, display: "flex", flexDirection: "column", gap: 14, maxHeight: "80vh" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div className="ks-sync-title" style={{ fontSize: 15 }}>
              全部生活记录（{entries.length}）
            </div>
            <div className="ks-sync-muted">按日期倒序整理，点击任意条可修改内容或标签</div>
          </div>
          <button type="button" className="ks-tool-btn" onClick={onClose} aria-label="关闭生活记录">
            <X size={17} />
          </button>
        </div>

        <div style={{ overflowY: "auto", display: "flex", flexDirection: "column", gap: 10, paddingRight: 2 }}>
          {entries.length === 0 ? (
            <div className="pace-empty">还没有生活记录，在首页点一下标签就能开始。</div>
          ) : (
            entries.map((note) => (
              <article key={note.date} className="pace-journal-entry">
                <div className="pace-journal-date">
                  <strong>{dateLabel(note.date)}</strong>
                  <span>周{weekdayShort(note.date)}</span>
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  {note.text && <p className="pace-journal-text">{note.text}</p>}
                  {note.tags.length > 0 && (
                    <div className="pace-tag-row" style={{ marginTop: note.text ? 6 : 0 }}>
                      {note.tags.map((t) => {
                        const meta = (TAG_META as Record<string, { icon: string; label: string }>)[t];
                        return (
                          <span key={t} className="ks-sync-badge">
                            {meta ? `${meta.icon} ${meta.label}` : t}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="ks-btn"
                  style={{ height: 28, fontSize: 11.5, padding: "0 10px", flexShrink: 0 }}
                  onClick={() => onEditNote(note.date)}
                >
                  编辑
                </button>
              </article>
            ))
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button
            type="button"
            className="ks-btn ks-btn-primary"
            onClick={() => onEditNote(selectedDate)}
          >
            <Plus size={14} /> 记一条
          </button>
        </div>
      </div>
    </FocusSheet>
  );
}

export interface NoteEditorModalProps {
  date: string | null;
  notes: HealthNote[];
  isMobile: boolean;
  onSave: (note: HealthNote) => Promise<void>;
  onClose: () => void;
}

export function NoteEditorModal({
  date,
  notes,
  isMobile,
  onSave,
  onClose,
}: NoteEditorModalProps) {
  const [editDate, setEditDate] = useState(date ?? "");
  const [text, setText] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!date) return;
    setEditDate(date);
    const existing = notes.find((n) => n.date === date);
    setText(existing?.text ?? "");
    setTags(existing?.tags ?? []);
    setError("");
  }, [date, notes]);

  if (!date) return null;

  const handleDateChange = (nextDate: string) => {
    setEditDate(nextDate);
    const existing = notes.find((n) => n.date === nextDate);
    setText(existing?.text ?? "");
    setTags(existing?.tags ?? []);
  };

  const toggleTag = (key: string) => {
    setTags((prev) => (prev.includes(key) ? prev.filter((t) => t !== key) : [...prev, key]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave({ date: editDate, text: text.trim(), tags });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FocusSheet
      open={Boolean(date)}
      onClose={onClose}
      variant={isMobile ? "bottom" : "modal"}
      maxWidth={500}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        style={{ padding: isMobile ? 0 : 20, display: "flex", flexDirection: "column", gap: 14 }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div className="ks-sync-title" style={{ fontSize: 15 }}>
            记一笔
          </div>
          <button type="button" className="ks-tool-btn" onClick={onClose} aria-label="关闭记录">
            <X size={17} />
          </button>
        </div>

        <div className="ks-field">
          <label>日期</label>
          <input
            type="date"
            className="ks-input"
            required
            value={editDate}
            onChange={(e) => handleDateChange(e.target.value)}
          />
        </div>

        <div className="ks-field">
          <label>想记住什么？</label>
          <textarea
            className="ks-textarea"
            style={{ fontFamily: "inherit", fontSize: 13, minHeight: 100 }}
            maxLength={1000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="比如：下午喝了美式，晚饭后散步很舒服…"
          />
        </div>

        <div className="ks-field">
          <label>生活标签</label>
          <div className="pace-tag-row">
            {Object.entries(TAG_META as Record<string, { icon: string; label: string }>).map(
              ([key, meta]) => {
                const active = tags.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    className={`pace-tag-btn ${active ? "is-active" : ""}`}
                    onClick={() => toggleTag(key)}
                  >
                    {active ? "✓ " : ""}
                    {meta.icon} {meta.label}
                  </button>
                );
              },
            )}
          </div>
        </div>

        {error && <div style={{ fontSize: 12, color: "var(--ks-warn-text)" }}>{error}</div>}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" className="ks-btn" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="ks-btn ks-btn-primary" disabled={saving}>
            {saving ? "保存中…" : "保存"}
          </button>
        </div>
      </form>
    </FocusSheet>
  );
}
