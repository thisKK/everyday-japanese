import Database from "better-sqlite3";
import { existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export type DB = Database.Database;

export function initSchema(db: DB): void {
  db.pragma("foreign_keys = OFF");
  db.exec(`
    CREATE TABLE IF NOT EXISTS languages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS known_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      language_id INTEGER NOT NULL REFERENCES languages(id),
      term TEXT NOT NULL,
      reading TEXT NOT NULL,
      meaning TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'manual',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS steps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      language_id INTEGER NOT NULL REFERENCES languages(id),
      step_date TEXT NOT NULL,
      type TEXT NOT NULL,
      anchor_item_id INTEGER NOT NULL REFERENCES known_items(id),
      result_text TEXT NOT NULL,
      result_reading TEXT NOT NULL,
      result_translation TEXT NOT NULL,
      new_word TEXT NOT NULL,
      new_word_reading TEXT NOT NULL,
      new_word_meaning TEXT NOT NULL,
      explanation TEXT NOT NULL,
      absorbed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

function hasColumn(db: DB, table: string, column: string): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as {
    name: string;
  }[];
  return rows.some((r) => r.name === column);
}

export function migrate(db: DB): void {
  // Collapse any duplicate known_items, keeping the lowest id per
  // (language_id, term) so existing steps.anchor_item_id references stay valid.
  db.exec(`
    DELETE FROM known_items
    WHERE id NOT IN (
      SELECT MIN(id) FROM known_items GROUP BY language_id, term
    );
  `);
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_known_items_lang_term ON known_items(language_id, term);",
  );

  // Vocabulary Universe columns (additive, idempotent).
  if (!hasColumn(db, "known_items", "category")) {
    db.exec(
      "ALTER TABLE known_items ADD COLUMN category TEXT NOT NULL DEFAULT 'general';",
    );
  }
  if (!hasColumn(db, "known_items", "learned_from_item_id")) {
    db.exec(
      "ALTER TABLE known_items ADD COLUMN learned_from_item_id INTEGER REFERENCES known_items(id);",
    );
  }
  if (!hasColumn(db, "steps", "category")) {
    db.exec(
      "ALTER TABLE steps ADD COLUMN category TEXT NOT NULL DEFAULT 'general';",
    );
  }
}

export function seedLanguages(db: DB): void {
  db.prepare(
    "INSERT OR IGNORE INTO languages (code, name) VALUES ('ja', 'Japanese')",
  ).run();
}

const JA_SEED = [
  { term: "こんにちは", reading: "konnichiwa", meaning: "hello" },
  { term: "みんな", reading: "minna", meaning: "everyone" },
  { term: "元気", reading: "genki", meaning: "well, fine" },
  { term: "ありがとう", reading: "arigatou", meaning: "thank you" },
  { term: "はい", reading: "hai", meaning: "yes" },
];

export function seedKnown(db: DB): void {
  const lang = db
    .prepare("SELECT id FROM languages WHERE code = 'ja'")
    .get() as { id: number } | undefined;
  if (!lang) return;
  const count = db
    .prepare("SELECT COUNT(*) AS c FROM known_items WHERE language_id = ?")
    .get(lang.id) as { c: number };
  if (count.c > 0) return;
  const insert = db.prepare(
    "INSERT INTO known_items (language_id, term, reading, meaning, source) VALUES (?, ?, ?, ?, 'manual')",
  );
  const tx = db.transaction(() => {
    for (const s of JA_SEED) insert.run(lang.id, s.term, s.reading, s.meaning);
  });
  tx();
}

export function createDb(path: string): DB {
  if (path !== ":memory:") {
    const dir = dirname(path);
    if (dir && !existsSync(dir)) mkdirSync(dir, { recursive: true });
  }
  const db = new Database(path);
  if (path !== ":memory:") db.pragma("journal_mode = WAL");
  initSchema(db);
  migrate(db);
  seedLanguages(db);
  seedKnown(db);
  return db;
}

let _db: DB | null = null;

export function getDb(): DB {
  if (!_db) _db = createDb(process.env.DB_PATH ?? "data/app.db");
  return _db;
}
