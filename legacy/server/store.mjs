import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { snapshotCoverage } from '../../src/domain/history.js';

import { TIMEZONE, DEFAULT_PREFERENCES, localDate, normalize, addSleepTotals, validatePreferences, validateNote } from '../../src/domain/health-model.js';
export { TIMEZONE, DEFAULT_PREFERENCES, METRICS, localDate } from '../../src/domain/health-model.js';

const PARSER_VERSION = 6;
const readJSON = file => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
export function normalizeSnapshot(directory) {
  return normalize(readJSON(path.join(directory, 'manifest.json')), type => readJSON(path.join(directory, type + '.json')),
    value => createHash('sha256').update(value).digest('hex').slice(0, 24));
}

export class HealthStore {
  constructor(root, databasePath = path.join(root, '.private', 'app', 'health.sqlite')) {
    this.root = root;
    if (databasePath !== ':memory:') mkdirSync(path.dirname(databasePath), { recursive: true });
    this.db = new DatabaseSync(databasePath);
    this.db.exec(readFileSync(new URL('../../src-tauri/schema.sql', import.meta.url), 'utf8'));
    if (!this.db.prepare('PRAGMA table_info(snapshots)').all().some(column => column.name === 'parser_version')) this.db.exec('ALTER TABLE snapshots ADD COLUMN parser_version INTEGER NOT NULL DEFAULT 1');
  }
  importExports() {
    const directory = path.join(this.root, 'data');
    if (!existsSync(directory)) return { imported: 0, skipped: 0 };
    const entries = [];
    const versions = new Map(this.db.prepare('SELECT id, parser_version FROM snapshots').all().map(row => [row.id, row.parser_version]));
    let skipped = 0;
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isDirectory() || versions.get(entry.name) >= PARSER_VERSION || !existsSync(path.join(directory, entry.name, 'manifest.json'))) continue;
      try { entries.push({ id: entry.name, ...normalizeSnapshot(path.join(directory, entry.name)) }); }
      catch { skipped++; }
    }
    entries.sort((a, b) => a.manifest.fetched_at.localeCompare(b.manifest.fetched_at));
    let imported = 0;
    for (const entry of entries) {
      this.db.exec('BEGIN');
      try {
        for (const incoming of entry.days) {
          const current = this.db.prepare('SELECT payload FROM days WHERE date = ?').get(incoming.date);
          const day = current ? JSON.parse(current.payload) : { date: incoming.date };
          // Missing fields are not zeros and never erase a previously saved reading.
          day._updated ??= {};
          for (const [key, value] of Object.entries(incoming)) {
            if (value !== null && (day._updated[key] ?? '') <= entry.manifest.fetched_at) {
              day[key] = value;
              day._updated[key] = entry.manifest.fetched_at;
            }
          }
          this.db.prepare('INSERT OR REPLACE INTO days VALUES (?, ?)').run(day.date, JSON.stringify(day));
        }
        for (const session of entry.sessions) {
          const current = this.db.prepare('SELECT payload FROM sleep WHERE id = ?').get(session.id);
          if (!current || (JSON.parse(current.payload).fetchedAt ?? '') <= entry.manifest.fetched_at) this.db.prepare('INSERT OR REPLACE INTO sleep VALUES (?, ?, ?)').run(session.id, session.date, JSON.stringify({ ...session, fetchedAt: entry.manifest.fetched_at }));
        }
        for (const [table, records, timestamp] of [['measurements', entry.weights, 'at'], ['heights', entry.heights ?? [], 'at'], ['workouts', entry.workouts, 'start']]) {
          for (const record of records) {
            const current = this.db.prepare(`SELECT payload FROM ${table} WHERE id = ?`).get(record.id);
            if (!current || (JSON.parse(current.payload).fetchedAt ?? '') <= entry.manifest.fetched_at) this.db.prepare(`INSERT OR REPLACE INTO ${table} VALUES (?, ?, ?)`).run(record.id, record[timestamp], JSON.stringify({ ...record, fetchedAt: entry.manifest.fetched_at }));
          }
        }
        let account;
        try { account = readJSON(path.join(directory, entry.id, 'identity.json')).healthUserId; } catch { /* Older archives may lack identity. */ }
        if (typeof account === 'string' && account) {
          this.db.prepare("INSERT OR IGNORE INTO sync_days(account,type,date) SELECT ?, value ->> 0, value ->> 1 FROM json_each(?)")
            .run(account, JSON.stringify(snapshotCoverage(entry.manifest)));
        }
        this.db.prepare('INSERT INTO snapshots (id, fetched_at, days, parser_version) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET parser_version = excluded.parser_version').run(entry.id, entry.manifest.fetched_at, entry.days.length, PARSER_VERSION);
        this.db.exec('COMMIT'); imported++;
      } catch (error) { this.db.exec('ROLLBACK'); throw error; }
    }
    return { imported, skipped };
  }
  coveredDays(account, from, to) {
    return this.db.prepare('SELECT type,date FROM sync_days WHERE account=? AND date BETWEEN ? AND ?')
      .all(account, from, to).map(row => [row.type, row.date]);
  }
  preferences() {
    const row = this.db.prepare('SELECT payload FROM preferences WHERE id = 1').get();
    return row ? { ...DEFAULT_PREFERENCES, ...JSON.parse(row.payload) } : { ...DEFAULT_PREFERENCES };
  }
  workout(id) {
    const row = this.db.prepare('SELECT payload FROM workouts WHERE id = ?').get(id);
    return row ? JSON.parse(row.payload) : null;
  }
  route(id) {
    const row = this.db.prepare('SELECT payload FROM routes WHERE id = ?').get(id);
    return row ? JSON.parse(row.payload) : null;
  }
  saveRoute(id, payload) {
    this.db.prepare('INSERT OR REPLACE INTO routes VALUES (?, ?)').run(id, JSON.stringify(payload));
    return payload;
  }
  intraday(date) {
    const row = this.db.prepare('SELECT payload FROM intraday WHERE date = ?').get(date);
    return row ? JSON.parse(row.payload) : null;
  }
  saveIntraday(date, payload) {
    this.db.prepare('INSERT OR REPLACE INTO intraday VALUES (?, ?)').run(date, JSON.stringify(payload));
    return payload;
  }
  swim(id) {
    const row = this.db.prepare('SELECT payload FROM swim_details WHERE id = ?').get(id);
    return row ? JSON.parse(row.payload) : null;
  }
  saveSwim(id, payload) {
    this.db.prepare('INSERT OR REPLACE INTO swim_details VALUES (?, ?)').run(id, JSON.stringify(payload));
    return payload;
  }
  savePreferences(value) {
    const preferences = validatePreferences(value);
    this.db.prepare('INSERT OR REPLACE INTO preferences VALUES (1, ?)').run(JSON.stringify(preferences));
    return preferences;
  }
  saveNote(value) {
    const note = validateNote(value);
    this.db.prepare('INSERT OR REPLACE INTO notes VALUES (?, ?)').run(note.date, JSON.stringify(note));
    return note;
  }
  dashboard() {
    const days = this.db.prepare('SELECT payload FROM days ORDER BY date').all().map(row => { const { _updated, ...day } = JSON.parse(row.payload); return day; });
    const sleep = this.db.prepare('SELECT payload FROM sleep ORDER BY date, id').all().map(row => JSON.parse(row.payload));
    const weights = this.db.prepare('SELECT payload FROM measurements ORDER BY at, id').all().map(row => JSON.parse(row.payload));
    const workouts = this.db.prepare('SELECT payload FROM workouts ORDER BY start DESC, id').all().map(row => { const { googleId, ...record } = JSON.parse(row.payload); return record; });
    const cachedRouteIds = this.db.prepare("SELECT id FROM routes WHERE COALESCE(json_extract(payload, '$.pointCount'), 0) > 0").all().map(row => row.id);
    const cachedSwimIds = this.db.prepare("SELECT id FROM swim_details WHERE COALESCE(json_extract(payload, '$.lengthCount'), 0) > 0").all().map(row => row.id);
    const latestHeightRow = this.db.prepare('SELECT payload FROM heights ORDER BY at DESC, id DESC LIMIT 1').get();
    const latestHeightCm = latestHeightRow ? JSON.parse(latestHeightRow.payload).cm ?? null : null;
    addSleepTotals(days, sleep);
    return {
      days, sleep, weights, latestHeightCm, workouts, cachedRouteIds, cachedSwimIds, preferences: this.preferences(),
      notes: this.db.prepare('SELECT payload FROM notes ORDER BY date').all().map(row => JSON.parse(row.payload)),
      timezone: TIMEZONE, today: localDate(),
      lastSync: this.db.prepare('SELECT MAX(fetched_at) AS time FROM snapshots').get().time,
      snapshotCount: this.db.prepare('SELECT COUNT(*) AS count FROM snapshots').get().count,
    };
  }
  close() { this.db.close(); }
}
