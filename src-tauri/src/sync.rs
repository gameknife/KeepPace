//! 知律 KeepPace independent COS end-to-end encrypted sync channel (`keeppace-sync/{ws}`).
//! Syncs `health.sqlite` ONLY across desktop & Android; strictly isolates `.private/ghealth/` OAuth credentials.

use crate::store::Store;
use chrono::Utc;
use keep_sync_cos::{
    ChannelProfile, SyncAutoPolicyResult, SyncConnectionTestResult, SyncEngine, SyncMaterial,
    SyncPayloadAdapter, SyncReconcileResult, SyncRemotePollResult, SyncResolveConflictRequest,
    SyncResolveConflictResult, SyncSetAutoPolicyRequest, SyncSetupCreateRequest,
    SyncSetupCreateResult, SyncSetupLinkRequest, SyncSetupLinkResult, SyncShareCodeGenerateRequest,
    SyncShareCodeParseRequest, SyncShareCodeParseResult, SyncShareCodeResult, SyncStatus,
};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use std::collections::BTreeSet;
use std::fs;
use std::path::PathBuf;
use tauri::{async_runtime, AppHandle, Manager};
use uuid::Uuid;

pub struct KeepPaceSyncState {
    pub sync_dir: PathBuf,
}

struct KeepPaceSyncAdapter {
    app: AppHandle,
}

impl KeepPaceSyncAdapter {
    fn new(app: AppHandle) -> Self {
        Self { app }
    }
}

fn sqlite_ident(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

/// Smart merge of two `health.sqlite` databases:
/// - `days`: field-level merge comparing `_updated[key]` timestamps
/// - `notes`: merges `tags` (union) and preserves non-empty/updated text
/// - Other tables (`sleep`, `measurements`, `heights`, `workouts`, `routes`, `intraday`, `swim_details`, `snapshots`, `preferences`, `sync_days`): clean upsert
pub fn merge_health_sqlite_bytes(remote_db: &[u8], local_db: &[u8]) -> Result<Vec<u8>, String> {
    let temp_root =
        std::env::temp_dir().join(format!("keeppace-sync-merge-{}", Uuid::new_v4().simple()));
    fs::create_dir_all(&temp_root).map_err(|e| format!("创建临时目录失败: {e}"))?;
    let remote_path = temp_root.join("remote.sqlite");
    let local_path = temp_root.join("local.sqlite");
    let merged_path = temp_root.join("merged.sqlite");

    let result = (|| -> Result<Vec<u8>, String> {
        fs::write(&remote_path, remote_db).map_err(|e| format!("写入远端临时库失败: {e}"))?;
        fs::write(&local_path, local_db).map_err(|e| format!("写入本地临时库失败: {e}"))?;
        fs::copy(&remote_path, &merged_path).map_err(|e| format!("初始化合并库失败: {e}"))?;

        let conn = Connection::open(&merged_path).map_err(|e| format!("打开合并库失败: {e}"))?;
        let local_escaped = local_path.to_string_lossy().replace('\'', "''");
        conn.execute_batch(&format!("ATTACH DATABASE '{local_escaped}' AS src;"))
            .map_err(|e| format!("附加本地库失败: {e}"))?;

        // 1. Field-level merge for `days`
        merge_days_table(&conn)?;
        // 2. Tag-union + non-empty text merge for `notes`
        merge_notes_table(&conn)?;

        // 3. Upsert remaining tables
        for table in [
            "sleep",
            "measurements",
            "heights",
            "workouts",
            "routes",
            "intraday",
            "swim_details",
            "snapshots",
            "preferences",
            "sync_days",
        ] {
            let main_exists: i64 = conn
                .query_row(
                    "SELECT COUNT(1) FROM main.sqlite_master WHERE type='table' AND name=?1",
                    [table],
                    |r| r.get(0),
                )
                .unwrap_or(0);
            let src_exists: i64 = conn
                .query_row(
                    "SELECT COUNT(1) FROM src.sqlite_master WHERE type='table' AND name=?1",
                    [table],
                    |r| r.get(0),
                )
                .unwrap_or(0);
            if main_exists == 0 || src_exists == 0 {
                continue;
            }
            let columns = read_table_columns(&conn, table)?;
            if columns.is_empty() {
                continue;
            }
            let table_q = sqlite_ident(table);
            let cols_csv = columns
                .iter()
                .map(|c| sqlite_ident(c))
                .collect::<Vec<_>>()
                .join(", ");
            let sql = format!(
                "INSERT OR REPLACE INTO main.{table_q} ({cols_csv}) SELECT {cols_csv} FROM src.{table_q};"
            );
            conn.execute_batch(&sql)
                .map_err(|e| format!("合并健康表失败 ({table}): {e}"))?;
        }

        conn.execute_batch("DETACH DATABASE src;")
            .map_err(|e| format!("分离本地库失败: {e}"))?;
        let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
        drop(conn);
        fs::read(&merged_path).map_err(|e| format!("读取合并库失败: {e}"))
    })();

    let _ = fs::remove_dir_all(&temp_root);
    result
}

fn read_table_columns(conn: &Connection, table: &str) -> Result<Vec<String>, String> {
    let pragma_sql = format!("PRAGMA main.table_info({})", sqlite_ident(table));
    let mut stmt = conn
        .prepare(&pragma_sql)
        .map_err(|e| format!("读取表结构失败 ({table}): {e}"))?;
    let rows = stmt
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|e| format!("遍历字段失败 ({table}): {e}"))?;
    let mut cols = Vec::new();
    for r in rows {
        cols.push(r.map_err(|e| format!("读取字段名失败 ({table}): {e}"))?);
    }
    Ok(cols)
}

fn merge_days_table(conn: &Connection) -> Result<(), String> {
    let mut stmt = conn
        .prepare("SELECT date, payload FROM src.days")
        .map_err(|e| format!("读取本地 days 失败: {e}"))?;
    let rows: Vec<(String, Value)> = stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Value>(1)?)))
        .map_err(|e| format!("遍历本地 days 失败: {e}"))?
        .collect::<Result<_, _>>()
        .map_err(|e| format!("解析本地 days 失败: {e}"))?;

    for (date, local_val) in rows {
        let remote_opt: Option<Value> = conn
            .query_row("SELECT payload FROM main.days WHERE date=?1", [&date], |r| {
                r.get(0)
            })
            .optional()
            .map_err(|e| format!("查询远端 days 失败: {e}"))?;

        let merged = match remote_opt {
            None => local_val,
            Some(mut remote_val) => {
                if let (Some(r_obj), Some(l_obj)) =
                    (remote_val.as_object_mut(), local_val.as_object())
                {
                    let r_upd = r_obj
                        .get("_updated")
                        .and_then(|v| v.as_object())
                        .cloned()
                        .unwrap_or_default();
                    let l_upd = l_obj
                        .get("_updated")
                        .and_then(|v| v.as_object())
                        .cloned()
                        .unwrap_or_default();
                    let mut merged_upd = r_upd.clone();

                    for (k, v) in l_obj {
                        if k == "_updated" || v.is_null() {
                            continue;
                        }
                        let r_ts = r_upd.get(k).and_then(|x| x.as_str()).unwrap_or("");
                        let l_ts = l_upd.get(k).and_then(|x| x.as_str()).unwrap_or("");
                        if !r_obj.contains_key(k) || r_obj[k].is_null() || l_ts >= r_ts {
                            r_obj.insert(k.clone(), v.clone());
                            if !l_ts.is_empty() {
                                merged_upd.insert(k.clone(), json!(l_ts));
                            }
                        }
                    }
                    if !merged_upd.is_empty() {
                        r_obj.insert("_updated".to_string(), Value::Object(merged_upd));
                    }
                }
                remote_val
            }
        };

        conn.execute(
            "INSERT OR REPLACE INTO main.days(date, payload) VALUES(?1, ?2)",
            params![date, merged],
        )
        .map_err(|e| format!("写入合并 days 失败: {e}"))?;
    }
    Ok(())
}

fn merge_notes_table(conn: &Connection) -> Result<(), String> {
    let mut stmt = conn
        .prepare("SELECT date, payload FROM src.notes")
        .map_err(|e| format!("读取本地 notes 失败: {e}"))?;
    let rows: Vec<(String, Value)> = stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Value>(1)?)))
        .map_err(|e| format!("遍历本地 notes 失败: {e}"))?
        .collect::<Result<_, _>>()
        .map_err(|e| format!("解析本地 notes 失败: {e}"))?;

    for (date, local_val) in rows {
        let remote_opt: Option<Value> = conn
            .query_row(
                "SELECT payload FROM main.notes WHERE date=?1",
                [&date],
                |r| r.get(0),
            )
            .optional()
            .map_err(|e| format!("查询远端 notes 失败: {e}"))?;

        let merged = match remote_opt {
            None => local_val,
            Some(remote_val) => {
                let mut tags = BTreeSet::<String>::new();
                for src in [&remote_val, &local_val] {
                    if let Some(arr) = src.get("tags").and_then(|v| v.as_array()) {
                        for item in arr {
                            if let Some(t) = item.as_str() {
                                tags.insert(t.to_string());
                            }
                        }
                    }
                }
                let local_text = local_val
                    .get("text")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .trim();
                let remote_text = remote_val
                    .get("text")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .trim();
                let text = if !local_text.is_empty() {
                    local_text
                } else {
                    remote_text
                };
                json!({
                    "date": date,
                    "text": text,
                    "tags": tags.into_iter().collect::<Vec<_>>(),
                })
            }
        };

        conn.execute(
            "INSERT OR REPLACE INTO main.notes(date, payload) VALUES(?1, ?2)",
            params![date, merged],
        )
        .map_err(|e| format!("写入合并 notes 失败: {e}"))?;
    }
    Ok(())
}

impl SyncPayloadAdapter for KeepPaceSyncAdapter {
    fn sync_dir(&self, create: bool) -> Result<PathBuf, String> {
        let dir = self.app.state::<KeepPaceSyncState>().sync_dir.clone();
        if create {
            fs::create_dir_all(&dir).map_err(|e| format!("创建同步目录失败: {e}"))?;
        }
        Ok(dir)
    }

    fn read_local(&self) -> Result<SyncMaterial, String> {
        let bytes = self.app.state::<Store>().checkpoint_and_read_bytes()?;
        Ok(SyncMaterial {
            primary_bytes: bytes,
            attachments: Vec::new(),
        })
    }

    fn write_local(&self, material: &SyncMaterial) -> Result<(), String> {
        self.app
            .state::<Store>()
            .replace_db_bytes(&material.primary_bytes)
    }

    fn merge_materials(
        &self,
        remote: &SyncMaterial,
        local: &SyncMaterial,
    ) -> Result<SyncMaterial, String> {
        let merged = merge_health_sqlite_bytes(&remote.primary_bytes, &local.primary_bytes)?;
        Ok(SyncMaterial {
            primary_bytes: merged,
            attachments: Vec::new(),
        })
    }

    fn backup_local_for_conflict(&self, prefix: &str) -> Result<PathBuf, String> {
        let db_path = self.app.state::<Store>().db_path();
        let backup_name = format!("{prefix}-{}.sqlite", Utc::now().format("%Y%m%d-%H%M%S"));
        let backup_path = db_path.with_file_name(backup_name);
        fs::copy(&db_path, &backup_path).map_err(|e| format!("备份冲突健康库失败: {e}"))?;
        Ok(backup_path)
    }
}

fn engine(app: AppHandle) -> SyncEngine<KeepPaceSyncAdapter> {
    SyncEngine::new(ChannelProfile::keeppace(), KeepPaceSyncAdapter::new(app))
}

#[tauri::command]
pub fn sync_setup_create(
    app: AppHandle,
    req: SyncSetupCreateRequest,
) -> Result<SyncSetupCreateResult, String> {
    engine(app).setup_create(req)
}

#[tauri::command]
pub fn sync_share_code_generate(
    app: AppHandle,
    req: SyncShareCodeGenerateRequest,
) -> Result<SyncShareCodeResult, String> {
    engine(app).share_code_generate(req)
}

#[tauri::command]
pub fn sync_share_code_parse(
    req: SyncShareCodeParseRequest,
) -> Result<SyncShareCodeParseResult, String> {
    SyncEngine::<KeepPaceSyncAdapter>::share_code_parse(ChannelProfile::keeppace(), req)
}

#[tauri::command]
pub fn sync_setup_link(
    app: AppHandle,
    req: SyncSetupLinkRequest,
) -> Result<SyncSetupLinkResult, String> {
    engine(app).setup_link(req)
}

#[tauri::command]
pub fn sync_test_connection(app: AppHandle) -> Result<SyncConnectionTestResult, String> {
    engine(app).test_connection()
}

#[tauri::command]
pub fn sync_status(app: AppHandle) -> Result<SyncStatus, String> {
    engine(app).status()
}

#[tauri::command]
pub async fn sync_poll_remote_update(app: AppHandle) -> Result<SyncRemotePollResult, String> {
    async_runtime::spawn_blocking(move || engine(app).poll_remote_update())
        .await
        .map_err(|e| format!("同步轮询任务失败: {e}"))?
}

#[tauri::command]
pub async fn sync_reconcile(app: AppHandle) -> Result<SyncReconcileResult, String> {
    async_runtime::spawn_blocking(move || engine(app).reconcile())
        .await
        .map_err(|e| format!("同步任务失败: {e}"))?
}

#[tauri::command]
pub fn sync_resolve_conflict(
    app: AppHandle,
    req: SyncResolveConflictRequest,
) -> Result<SyncResolveConflictResult, String> {
    engine(app).resolve_conflict(req)
}

#[tauri::command]
pub fn sync_set_auto_policy(
    app: AppHandle,
    req: SyncSetAutoPolicyRequest,
) -> Result<SyncAutoPolicyResult, String> {
    engine(app).set_auto_policy(req)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_db_bytes(setup: impl FnOnce(&Connection)) -> Vec<u8> {
        let tmp = tempfile::NamedTempFile::new().unwrap();
        let conn = Connection::open(tmp.path()).unwrap();
        conn.execute_batch(include_str!("../../server/schema.sql"))
            .unwrap();
        setup(&conn);
        let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
        drop(conn);
        fs::read(tmp.path()).unwrap()
    }

    #[test]
    fn merge_health_sqlite_preserves_desktop_fitbit_and_mobile_notes() {
        let remote = make_db_bytes(|c| {
            c.execute(
                "INSERT INTO days(date, payload) VALUES(?1, ?2)",
                params![
                    "2026-11-30",
                    json!({"date":"2026-11-30","steps":9100,"rhr":56,"_updated":{"steps":"2026-11-30T10:00:00Z","rhr":"2026-11-30T10:00:00Z"}})
                ],
            )
            .unwrap();
            c.execute(
                "INSERT INTO notes(date, payload) VALUES(?1, ?2)",
                params![
                    "2026-11-30",
                    json!({"date":"2026-11-30","text":"桌面端记录","tags":["caffeine"]})
                ],
            )
            .unwrap();
        });

        let local = make_db_bytes(|c| {
            c.execute(
                "INSERT INTO days(date, payload) VALUES(?1, ?2)",
                params![
                    "2026-11-30",
                    json!({"date":"2026-11-30","steps":8200,"hrv":64,"_updated":{"steps":"2026-11-30T08:00:00Z","hrv":"2026-11-30T11:00:00Z"}})
                ],
            )
            .unwrap();
            c.execute(
                "INSERT INTO notes(date, payload) VALUES(?1, ?2)",
                params![
                    "2026-11-30",
                    json!({"date":"2026-11-30","text":"手机随手记一句","tags":["exercise"]})
                ],
            )
            .unwrap();
        });

        let merged_bytes = merge_health_sqlite_bytes(&remote, &local).expect("merge ok");
        let tmp = tempfile::NamedTempFile::new().unwrap();
        fs::write(tmp.path(), &merged_bytes).unwrap();
        let conn = Connection::open(tmp.path()).unwrap();

        let day: Value = conn
            .query_row("SELECT payload FROM days WHERE date='2026-11-30'", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(day["steps"], 9100); // remote newer timestamp wins
        assert_eq!(day["rhr"], 56); // remote preserved
        assert_eq!(day["hrv"], 64); // local newer field preserved

        let note: Value = conn
            .query_row("SELECT payload FROM notes WHERE date='2026-11-30'", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(note["text"], "手机随手记一句");
        let tags: Vec<&str> = note["tags"]
            .as_array()
            .unwrap()
            .iter()
            .filter_map(|v| v.as_str())
            .collect();
        assert!(tags.contains(&"caffeine"));
        assert!(tags.contains(&"exercise"));
    }
}
