use anyhow::{bail, ensure, Context, Result};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};

const TYPES: &[&str] = &[
    "steps",
    "sleep",
    "heart-rate",
    "daily-resting-heart-rate",
    "daily-heart-rate-variability",
    "daily-sleep-temperature-derivations",
    "daily-respiratory-rate",
    "daily-oxygen-saturation",
    "active-zone-minutes",
    "active-minutes",
    "time-in-heart-rate-zone",
    "daily-heart-rate-zones",
    "active-energy-burned",
    "total-calories",
    "distance",
    "weight",
    "height",
    "exercise",
];
const PARSER: i64 = 6;

pub struct Store {
    pub(super) root: PathBuf,
    db: Mutex<Connection>,
    writing: Mutex<Option<String>>,
}

pub fn read_json(path: &Path) -> Result<Value> {
    Ok(serde_json::from_str(
        fs::read_to_string(path)?.trim_start_matches('\u{feff}'),
    )?)
}
pub fn write_json(path: &Path, value: &Value) -> Result<()> {
    let mut file = tempfile::NamedTempFile::new_in(path.parent().context("缺少保存目录")?)?;
    serde_json::to_writer(&mut file, value)?;
    file.persist(path)?;
    Ok(())
}
fn field<'a>(v: &'a Value, key: &str) -> Result<&'a str> {
    v[key].as_str().context("记录字段无效")
}
fn safe_name(s: &str) -> bool {
    !s.is_empty()
        && s.bytes()
            .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
}
fn rows(db: &Connection, sql: &str) -> Result<Vec<Value>> {
    let mut stmt = db.prepare(sql)?;
    let records = stmt
        .query_map([], |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    Ok(records)
}
fn imported(db: &Connection, id: &str) -> Result<bool> {
    let version = db
        .query_row(
            "SELECT parser_version FROM snapshots WHERE id=?",
            [id],
            |row| row.get::<_, i64>(0),
        )
        .optional()?;
    Ok(version.unwrap_or(0) >= PARSER)
}

impl Store {
    pub fn open(root: PathBuf) -> Result<Self> {
        let dir = root.join(".private/app");
        fs::create_dir_all(&dir)?;
        let db = Connection::open(dir.join("health.sqlite"))?;
        db.execute_batch(include_str!("../../server/schema.sql"))?;
        if !db.query_row("SELECT EXISTS(SELECT 1 FROM pragma_table_info('snapshots') WHERE name='parser_version')", [], |r| r.get::<_, bool>(0))? {
            db.execute_batch("ALTER TABLE snapshots ADD COLUMN parser_version INTEGER NOT NULL DEFAULT 1")?;
        }
        Ok(Self {
            root,
            db: Mutex::new(db),
            writing: Mutex::new(None),
        })
    }

    pub fn db_path(&self) -> PathBuf {
        self.root.join(".private/app/health.sqlite")
    }

    pub fn checkpoint_and_read_bytes(&self) -> Result<Vec<u8>, String> {
        let db = self.db.lock().map_err(|_| "数据库锁异常".to_string())?;
        let _ = db.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
        let path = self.db_path();
        fs::read(&path).map_err(|e| format!("读取 health.sqlite 失败: {e}"))
    }

    pub fn replace_db_bytes(&self, bytes: &[u8]) -> Result<(), String> {
        let mut guard = self.db.lock().map_err(|_| "数据库锁异常".to_string())?;
        let path = self.db_path();
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("创建数据库目录失败: {e}"))?;
        }

        // Release Windows file handle on health.sqlite before atomic swap
        let placeholder = Connection::open_in_memory()
            .map_err(|e| format!("创建临时内存连接失败: {e}"))?;
        let old = std::mem::replace(&mut *guard, placeholder);
        drop(old);

        let tmp = path.with_extension("sync.tmp.sqlite");
        fs::write(&tmp, bytes).map_err(|e| format!("写入同步临时库失败: {e}"))?;
        let _ = fs::remove_file(format!("{}-wal", path.to_string_lossy()));
        let _ = fs::remove_file(format!("{}-shm", path.to_string_lossy()));
        if let Err(err) = fs::rename(&tmp, &path) {
            let _ = fs::remove_file(&path);
            fs::rename(&tmp, &path).map_err(|_| format!("替换 health.sqlite 失败: {err}"))?;
        }

        let reopened = Connection::open(&path).map_err(|e| format!("重新打开 health.sqlite 失败: {e}"))?;
        reopened
            .execute_batch(include_str!("../../server/schema.sql"))
            .map_err(|e| format!("迁移同步数据库结构失败: {e}"))?;
        *guard = reopened;
        Ok(())
    }
    pub fn handle(&self, action: &str, data: Value) -> Result<Value> {
        let mut db = self.db.lock().unwrap();
        let archive = self.root.join("data");
        match action {
            "dashboard" => Ok(json!({
                "days": rows(&db, "SELECT json_remove(payload,'$._updated') FROM days ORDER BY date")?,
                "sleep": rows(&db, "SELECT payload FROM sleep ORDER BY date,id")?,
                "weights": rows(&db, "SELECT payload FROM measurements ORDER BY at,id")?,
                "latestHeightCm": db.query_row("SELECT json_extract(payload, '$.cm') FROM heights ORDER BY at DESC, id DESC LIMIT 1", [], |r| r.get::<_, Option<f64>>(0)).optional()?.flatten(),
                "workouts": rows(&db, "SELECT json_remove(payload,'$.googleId') FROM workouts ORDER BY start DESC,id")?,
                "cachedRouteIds": db.prepare("SELECT id FROM routes WHERE COALESCE(json_extract(payload, '$.pointCount'), 0) > 0")?.query_map([], |r| r.get::<_, String>(0))?.collect::<rusqlite::Result<Vec<_>>>()?,
                "cachedSwimIds": db.prepare("SELECT id FROM swim_details WHERE COALESCE(json_extract(payload, '$.lengthCount'), 0) > 0")?.query_map([], |r| r.get::<_, String>(0))?.collect::<rusqlite::Result<Vec<_>>>()?,
                "notes": rows(&db, "SELECT payload FROM notes ORDER BY date")?,
                "preferences": rows(&db, "SELECT payload FROM preferences WHERE id=1")?.pop(),
                "lastSync": db.query_row("SELECT MAX(fetched_at) FROM snapshots", [], |r| r.get::<_,Option<String>>(0))?,
                "snapshotCount": db.query_row("SELECT COUNT(*) FROM snapshots", [], |r| r.get::<_,i64>(0))?,
                "connected": self.root.join(".private/ghealth/credentials.json").is_file()
            })),
            "coverage" => Ok(db.query_row(
                "SELECT json_group_array(json_array(type,date)) FROM sync_days WHERE account=? AND date BETWEEN ? AND ?",
                params![field(&data, "account")?, field(&data, "from")?, field(&data, "to")?], |r| r.get(0))?),
            "preferences" => {
                db.execute("INSERT OR REPLACE INTO preferences VALUES(1,?)", [&data])?;
                Ok(data)
            }
            "note" => {
                db.execute(
                    "INSERT OR REPLACE INTO notes VALUES(?,?)",
                    params![field(&data, "date")?, data],
                )?;
                Ok(data)
            }
            "route" => {
                let id = field(&data, "id")?;
                let workout: Value =
                    db.query_row("SELECT payload FROM workouts WHERE id=?", [id], |r| {
                        r.get(0)
                    })?;
                let cached: Option<Value> = db
                    .query_row("SELECT payload FROM routes WHERE id=?", [id], |r| r.get(0))
                    .optional()?;
                Ok(
                    json!({"googleId":workout["googleId"], "updatedAt":workout["updatedAt"], "cached":cached}),
                )
            }
            "saveRoute" => {
                db.execute(
                    "INSERT OR REPLACE INTO routes VALUES(?,?)",
                    params![field(&data, "id")?, data["route"]],
                )?;
                Ok(Value::Null)
            }
            "intraday" => {
                let date = field(&data, "date")?;
                let cached: Option<Value> = db
                    .query_row("SELECT payload FROM intraday WHERE date=?", [date], |r| {
                        r.get(0)
                    })
                    .optional()?;
                Ok(cached.unwrap_or(Value::Null))
            }
            "saveIntraday" => {
                db.execute(
                    "INSERT OR REPLACE INTO intraday VALUES(?,?)",
                    params![field(&data, "date")?, data["intraday"]],
                )?;
                Ok(Value::Null)
            }
            "swim" => {
                let id = field(&data, "id")?;
                let workout: Value =
                    db.query_row("SELECT payload FROM workouts WHERE id=?", [id], |r| {
                        r.get(0)
                    })?;
                let cached: Option<Value> = db
                    .query_row("SELECT payload FROM swim_details WHERE id=?", [id], |r| {
                        r.get(0)
                    })
                    .optional()?;
                Ok(json!({"workout": workout, "cached": cached}))
            }
            "saveSwim" => {
                db.execute(
                    "INSERT OR REPLACE INTO swim_details VALUES(?,?)",
                    params![field(&data, "id")?, data["swim"]],
                )?;
                Ok(Value::Null)
            }
            "pending" => {
                let mut pending = vec![];
                if archive.is_dir() {
                    for entry in fs::read_dir(archive)? {
                        let entry = entry?;
                        let id = entry.file_name().to_string_lossy().into_owned();
                        if !entry.file_type()?.is_dir() || !safe_name(&id) {
                            continue;
                        }
                        if imported(&db, &id)? {
                            continue;
                        }
                        if let Ok(m) = read_json(&entry.path().join("manifest.json")) {
                            if let Some(at) = m["fetched_at"].as_str() {
                                pending.push((at.to_owned(), id));
                            }
                        }
                    }
                }
                pending.sort();
                Ok(json!(pending
                    .into_iter()
                    .map(|(_, id)| id)
                    .collect::<Vec<_>>()))
            }
            "snapshot" => {
                let id = field(&data, "id")?;
                ensure!(safe_name(id), "无效快照");
                let dir = archive.join(id);
                let manifest = read_json(&dir.join("manifest.json"))?;
                let mut docs = json!({});
                for result in manifest["results"].as_array().context("快照无效")? {
                    let kind = field(result, "type")?;
                    if TYPES.contains(&kind) {
                        docs[kind] = read_json(&dir.join(format!("{kind}.json")))?;
                    }
                }
                let identity = read_json(&dir.join("identity.json")).unwrap_or_default();
                Ok(json!({"manifest":manifest,"docs":docs,"account":identity["healthUserId"].as_str()}))
            }
            "import" => {
                import(&mut db, &data)?;
                Ok(Value::Null)
            }
            "begin" => {
                fs::create_dir_all(&archive)?;
                let dir = tempfile::Builder::new()
                    .prefix("sync-")
                    .tempdir_in(archive)?
                    .keep();
                fs::create_dir(dir.join(".parts"))?;
                let id = dir.file_name().unwrap().to_string_lossy().into_owned();
                *self.writing.lock().unwrap() = Some(id.clone());
                Ok(json!(id))
            }
            "write" => {
                let id = field(&data, "id")?;
                let mut active = self.writing.lock().unwrap();
                ensure!(active.as_deref() == Some(id), "同步已结束");
                let file = field(&data, "file")?;
                let stem = file.strip_suffix(".json").context("无效快照文件")?;
                ensure!(
                    TYPES.contains(&stem)
                        || matches!(stem, "identity" | "manifest")
                        || stem.strip_prefix(".parts/").is_some_and(safe_name),
                    "无效快照文件"
                );
                write_json(&archive.join(id).join(file), &data["value"])?;
                if stem == "manifest" {
                    *active = None;
                }
                Ok(Value::Null)
            }
            _ => bail!("未知的本地操作"),
        }
    }
}

// Use the same stable IDs, field-level timestamps and transaction boundary as the web store.
fn import(db: &mut Connection, snapshot: &Value) -> Result<()> {
    let id = field(snapshot, "id")?;
    let at = field(&snapshot["manifest"], "fetched_at")?;
    let tx = db.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
    if imported(&tx, id)? {
        return Ok(());
    }
    let days = snapshot["days"].as_array().context("无效的日期记录")?;
    for day in days {
        let date = field(day, "date")?;
        let mut saved: Value = tx
            .query_row("SELECT payload FROM days WHERE date=?", [date], |r| {
                r.get(0)
            })
            .optional()?
            .unwrap_or_else(|| json!({"date":date}));
        for (key, val) in day.as_object().context("无效的日期记录")? {
            if !val.is_null() && saved["_updated"][key].as_str().unwrap_or("") <= at {
                saved[key] = val.clone();
                saved["_updated"][key] = json!(at);
            }
        }
        tx.execute(
            "INSERT OR REPLACE INTO days VALUES(?,?)",
            params![date, saved],
        )?;
    }
    for (key, table, time, required) in [
        ("sessions", "sleep", "date", true),
        ("weights", "measurements", "at", true),
        ("heights", "heights", "at", false),
        ("workouts", "workouts", "start", true),
    ] {
        let records = match snapshot[key].as_array() {
            Some(list) => list,
            None if !required => continue,
            None => bail!("快照格式无效"),
        };
        let sql = format!("INSERT INTO {table} VALUES(?1,?2,?3) ON CONFLICT(id) DO UPDATE SET {time}=excluded.{time},payload=excluded.payload WHERE COALESCE(json_extract(payload,'$.fetchedAt'),'') <= ?4");
        let mut stmt = tx.prepare(&sql)?;
        for record in records {
            let hash =
                format!("{:x}", Sha256::digest(field(record, "id")?.as_bytes()))[..24].to_owned();
            let mut payload = record.clone();
            payload["id"] = json!(hash);
            payload["fetchedAt"] = json!(at);
            stmt.execute(params![hash, field(record, time)?, payload, at])?;
        }
    }
    if let Some(account) = snapshot["account"].as_str() {
        tx.execute("INSERT OR IGNORE INTO sync_days(account,type,date) SELECT ?, value ->> 0, value ->> 1 FROM json_each(?)",
            params![account,snapshot["covered"]])?;
    }
    tx.execute(
        "INSERT OR REPLACE INTO snapshots(id,fetched_at,days,parser_version) VALUES(?,?,?,?)",
        params![id, at, days.len() as i64, PARSER],
    )?;
    tx.commit()?;
    Ok(())
}
