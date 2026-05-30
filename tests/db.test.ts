import { describe, it, expect } from "vitest";
import Database from "better-sqlite3";
import { initSchema, seedLanguages, seedKnown } from "../lib/db";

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
});
