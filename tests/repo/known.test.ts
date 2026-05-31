import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initSchema, seedLanguages } from "../../lib/db";
import {
  listKnown,
  createKnown,
  updateKnown,
  deleteKnown,
} from "../../lib/repo/known";

let db: Database.Database;

beforeEach(() => {
  db = new Database(":memory:");
  initSchema(db);
  seedLanguages(db);
});

describe("known repo", () => {
  it("creates and lists items for a language", () => {
    createKnown(db, {
      language_id: 1,
      term: "猫",
      reading: "neko",
      meaning: "cat",
      source: "manual",
    });
    const items = listKnown(db, 1);
    expect(items.length).toBe(1);
    expect(items[0].term).toBe("猫");
    expect(items[0].source).toBe("manual");
  });

  it("updates an item", () => {
    const created = createKnown(db, {
      language_id: 1,
      term: "犬",
      reading: "inu",
      meaning: "dog",
      source: "manual",
    });
    const updated = updateKnown(db, created.id, {
      term: "犬",
      reading: "inu",
      meaning: "a dog",
    });
    expect(updated?.meaning).toBe("a dog");
  });

  it("returns null when updating a missing item", () => {
    expect(
      updateKnown(db, 999, { term: "x", reading: "x", meaning: "x" }),
    ).toBeNull();
  });

  it("deletes an item", () => {
    const created = createKnown(db, {
      language_id: 1,
      term: "魚",
      reading: "sakana",
      meaning: "fish",
      source: "manual",
    });
    expect(deleteKnown(db, created.id)).toBe(true);
    expect(listKnown(db, 1).length).toBe(0);
  });

  it("returns false when deleting a missing item", () => {
    expect(deleteKnown(db, 999)).toBe(false);
  });

  it("lists nothing for a language with no items", () => {
    expect(listKnown(db, 1).length).toBe(0);
  });

  it("returns the existing item instead of duplicating a known term", () => {
    const first = createKnown(db, {
      language_id: 1,
      term: "猫",
      reading: "neko",
      meaning: "cat",
      source: "manual",
    });
    const again = createKnown(db, {
      language_id: 1,
      term: "猫",
      reading: "neko",
      meaning: "cat",
      source: "expansion",
    });
    expect(again.id).toBe(first.id);
    expect(listKnown(db, 1).length).toBe(1);
  });
});
