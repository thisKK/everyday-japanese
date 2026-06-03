import { describe, it, expect } from "vitest";
import Database from "better-sqlite3";
import { initSchema, seedLanguages, seedKnown, migrate } from "../lib/db";

function freshDb() {
  const db = new Database(":memory:");
  initSchema(db);
  seedLanguages(db);
  return db;
}

describe("db schema & seed", () => {
  it("creates tables and seeds Japanese as language id 1", () => {
    const db = freshDb();
    const lang = db
      .prepare("SELECT * FROM languages WHERE code = 'ja'")
      .get() as any;
    expect(lang.id).toBe(1);
    expect(lang.name).toBe("Japanese");
  });

  it("seeds five beginner known words for Japanese", () => {
    const db = freshDb();
    seedKnown(db);
    const rows = db
      .prepare("SELECT * FROM known_items WHERE language_id = 1")
      .all();
    expect(rows.length).toBe(5);
    const terms = rows.map((r: any) => r.term);
    expect(terms).toContain("こんにちは");
  });

  it("seedKnown is idempotent", () => {
    const db = freshDb();
    seedKnown(db);
    seedKnown(db);
    const count = db
      .prepare("SELECT COUNT(*) AS c FROM known_items")
      .get() as any;
    expect(count.c).toBe(5);
  });

  it("dedupes duplicate known_items keeping the earliest row", () => {
    const db = freshDb();
    seedKnown(db);
    // Pre-migration state: insert a duplicate of a seeded term.
    db.prepare(
      "INSERT INTO known_items (language_id, term, reading, meaning, source) VALUES (1, 'こんにちは', 'konnichiwa', 'hello', 'expansion')",
    ).run();
    const before = db
      .prepare(
        "SELECT COUNT(*) AS c FROM known_items WHERE term = 'こんにちは'",
      )
      .get() as { c: number };
    expect(before.c).toBe(2);

    migrate(db);

    const rows = db
      .prepare(
        "SELECT id FROM known_items WHERE term = 'こんにちは' ORDER BY id",
      )
      .all() as { id: number }[];
    expect(rows.length).toBe(1);
    expect(rows[0].id).toBe(1); // earliest (seeded) row kept
  });

  it("migrate adds a unique index that blocks duplicate known_items", () => {
    const db = freshDb();
    seedKnown(db);
    migrate(db);
    expect(() =>
      db
        .prepare(
          "INSERT INTO known_items (language_id, term, reading, meaning, source) VALUES (1, 'こんにちは', 'x', 'y', 'expansion')",
        )
        .run(),
    ).toThrow();
  });

  it("migrate adds category and learned_from_item_id columns, idempotently", () => {
    const db = freshDb();
    seedKnown(db);
    migrate(db);
    migrate(db); // second run must not throw

    const cols = db.prepare("PRAGMA table_info(known_items)").all() as {
      name: string;
    }[];
    const names = cols.map((c) => c.name);
    expect(names).toContain("category");
    expect(names).toContain("learned_from_item_id");

    const stepCols = db.prepare("PRAGMA table_info(steps)").all() as {
      name: string;
    }[];
    expect(stepCols.map((c) => c.name)).toContain("category");

    // existing rows get the default category
    const row = db
      .prepare("SELECT category FROM known_items LIMIT 1")
      .get() as {
      category: string;
    };
    expect(row.category).toBe("general");
  });
});
