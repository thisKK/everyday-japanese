import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initSchema, seedLanguages, migrate } from "../lib/db";
import { createKnown } from "../lib/repo/known";
import {
  coverageFor,
  computeMetrics,
  buildUniverse,
  backfillEdges,
} from "../lib/universe";

let db: Database.Database;

beforeEach(() => {
  db = new Database(":memory:");
  initSchema(db);
  migrate(db);
  seedLanguages(db);
});

describe("coverageFor", () => {
  it("reports the first milestone the learner has not yet reached", () => {
    expect(coverageFor(0)).toEqual({ label: "N5", target: 800, percent: 0 });
    expect(coverageFor(400)).toEqual({ label: "N5", target: 800, percent: 50 });
  });

  it("advances to the next milestone once one is met", () => {
    const c = coverageFor(800);
    expect(c.label).toBe("N4");
    expect(c.target).toBe(1500);
  });

  it("caps percent at 100 past the final milestone", () => {
    const c = coverageFor(99999);
    expect(c.label).toBe("N1");
    expect(c.percent).toBe(100);
  });
});

describe("computeMetrics", () => {
  it("counts words and words added in the last 7 days relative to now", () => {
    // old word (created 30 days ago), new word (today)
    db.prepare(
      "INSERT INTO known_items (language_id, term, reading, meaning, source, category, created_at) VALUES (1,'古','furu','old','manual','time','2026-05-01 10:00:00')",
    ).run();
    createKnown(db, {
      language_id: 1,
      term: "新",
      reading: "shin",
      meaning: "new",
      source: "manual",
      category: "time",
    });

    const m = computeMetrics(db, 1, "2026-05-31");
    expect(m.wordsKnown).toBe(2);
    expect(m.addedThisWeek).toBe(1); // only the one created "today"
    expect(m.phrases).toBe(0);
    expect(m.coverage.label).toBe("N5");
  });
});

describe("buildUniverse", () => {
  it("returns all known items as nodes and lineage as edges", () => {
    const parent = createKnown(db, {
      language_id: 1,
      term: "猫",
      reading: "neko",
      meaning: "cat",
      source: "manual",
      category: "animals",
    });
    const child = createKnown(db, {
      language_id: 1,
      term: "好き",
      reading: "suki",
      meaning: "to like",
      source: "expansion",
      category: "feelings",
      learned_from_item_id: parent.id,
    });

    const u = buildUniverse(db, 1, "2026-05-31");
    expect(u.nodes.map((n) => n.id).sort()).toEqual(
      [parent.id, child.id].sort(),
    );
    expect(u.edges).toEqual([{ source: child.id, target: parent.id }]);
    expect(u.metrics.wordsKnown).toBe(2);
  });

  it("produces no edges when nothing has a lineage parent", () => {
    createKnown(db, {
      language_id: 1,
      term: "水",
      reading: "mizu",
      meaning: "water",
      source: "manual",
    });
    const u = buildUniverse(db, 1, "2026-05-31");
    expect(u.edges).toEqual([]);
  });
});

describe("backfillEdges", () => {
  it("links pre-existing expansion words to their step anchor", () => {
    const anchor = createKnown(db, {
      language_id: 1,
      term: "猫",
      reading: "neko",
      meaning: "cat",
      source: "manual",
      category: "animals",
    });
    // a word that was absorbed before lineage tracking existed (no parent set)
    const orphan = createKnown(db, {
      language_id: 1,
      term: "好き",
      reading: "suki",
      meaning: "to like",
      source: "expansion",
      category: "feelings",
    });
    // an absorbed step recording how 好き grew from 猫
    db.prepare(
      `INSERT INTO steps
         (language_id, step_date, type, anchor_item_id, result_text, result_reading,
          result_translation, new_word, new_word_reading, new_word_meaning, explanation, category, absorbed)
       VALUES (1,'2026-05-20','branch',?, '猫が好き','neko ga suki','I like cats','好き','suki','to like','x','feelings',1)`,
    ).run(anchor.id);

    const updated = backfillEdges(db, 1);
    expect(updated).toBe(1);

    const reloaded = db
      .prepare("SELECT learned_from_item_id FROM known_items WHERE id = ?")
      .get(orphan.id) as { learned_from_item_id: number };
    expect(reloaded.learned_from_item_id).toBe(anchor.id);
  });
});
