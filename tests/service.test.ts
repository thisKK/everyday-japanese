import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initSchema, seedLanguages, seedKnown, migrate } from "../lib/db";
import { runStep, absorbStep } from "../lib/service";
import { listKnown } from "../lib/repo/known";
import { recentSteps } from "../lib/repo/steps";
import type { AiClient } from "../lib/ai";

let db: Database.Database;

const validJson = JSON.stringify({
  type: "extend",
  anchor_item_id: 1,
  result_text: "こんにちは、みんな",
  result_reading: "konnichiwa, minna",
  result_translation: "hello, everyone",
  new_word: "ねこ",
  new_word_reading: "neko",
  new_word_meaning: "cat",
  explanation: "Greets a group.",
});

beforeEach(() => {
  db = new Database(":memory:");
  initSchema(db);
  migrate(db);
  seedLanguages(db);
  seedKnown(db);
});

describe("runStep", () => {
  it("persists and returns a step on success", async () => {
    const client: AiClient = { generate: async () => validJson };
    const r = await runStep(db, client, 1, "2026-05-31");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.step.result_text).toBe("こんにちは、みんな");
    expect(recentSteps(db, 1, 5).length).toBe(1);
  });

  it("returns an error and persists nothing on failure", async () => {
    const client: AiClient = { generate: async () => "broken" };
    const r = await runStep(db, client, 1, "2026-05-31");
    expect(r.ok).toBe(false);
    expect(recentSteps(db, 1, 5).length).toBe(0);
  });

  it("returns an error when the language has no registered pack", async () => {
    const info = db
      .prepare("INSERT INTO languages (code, name) VALUES ('xx', 'Testish')")
      .run();
    const client: AiClient = { generate: async () => validJson };
    const r = await runStep(
      db,
      client,
      Number(info.lastInsertRowid),
      "2026-05-31",
    );
    expect(r.ok).toBe(false);
  });
});

describe("absorbStep", () => {
  it("adds the new word to known items and marks the step absorbed", async () => {
    const client: AiClient = { generate: async () => validJson };
    const r = await runStep(db, client, 1, "2026-05-31");
    if (!r.ok) throw new Error("setup failed");
    const before = listKnown(db, 1).length;
    const added = absorbStep(db, r.step.id);
    expect(added?.term).toBe("ねこ");
    expect(added?.source).toBe("expansion");
    expect(listKnown(db, 1).length).toBe(before + 1);
    expect(recentSteps(db, 1, 5)[0].absorbed).toBe(1);
  });

  it("returns null for an unknown step id", () => {
    expect(absorbStep(db, 999)).toBeNull();
  });

  it("does not absorb the same step twice", async () => {
    const client: AiClient = { generate: async () => validJson };
    const r = await runStep(db, client, 1, "2026-05-31");
    if (!r.ok) throw new Error("setup failed");
    const first = absorbStep(db, r.step.id);
    expect(first).not.toBeNull();
    const countAfterFirst = listKnown(db, 1).length;
    const second = absorbStep(db, r.step.id);
    expect(second).toBeNull();
    expect(listKnown(db, 1).length).toBe(countAfterFirst);
  });

  it("does not duplicate a word already known", async () => {
    const dupJson = JSON.stringify({
      type: "extend",
      anchor_item_id: 1,
      result_text: "こんにちは",
      result_reading: "konnichiwa",
      result_translation: "hello",
      new_word: "こんにちは",
      new_word_reading: "konnichiwa",
      new_word_meaning: "hello",
      explanation: "Already a known greeting.",
    });
    const client: AiClient = { generate: async () => dupJson };
    const r = await runStep(db, client, 1, "2026-05-31");
    if (!r.ok) throw new Error("setup failed");
    const before = listKnown(db, 1).length;
    const added = absorbStep(db, r.step.id);
    expect(added?.term).toBe("こんにちは");
    expect(listKnown(db, 1).length).toBe(before); // no new row added
  });

  it("absorb records the step's category and lineage on the new word", async () => {
    const json = JSON.stringify({
      type: "branch",
      anchor_item_id: 1,
      result_text: "みんな、元気",
      result_reading: "minna, genki",
      result_translation: "everyone, healthy",
      new_word: "犬",
      new_word_reading: "inu",
      new_word_meaning: "dog",
      explanation: "Talk about a dog.",
      category: "animals",
    });
    const client: AiClient = { generate: async () => json };
    const r = await runStep(db, client, 1, "2026-05-31");
    if (!r.ok) throw new Error("setup failed");

    const added = absorbStep(db, r.step.id);
    expect(added?.category).toBe("animals");
    expect(added?.learned_from_item_id).toBe(1);
  });

  it("absorb leaves lineage null when the step has no anchor (anchor_item_id 0)", async () => {
    const json = JSON.stringify({
      type: "branch",
      anchor_item_id: 0,
      result_text: "犬",
      result_reading: "inu",
      result_translation: "dog",
      new_word: "鳥",
      new_word_reading: "tori",
      new_word_meaning: "bird",
      explanation: "A bird.",
      category: "animals",
    });
    const client: AiClient = { generate: async () => json };
    const r = await runStep(db, client, 1, "2026-05-31");
    if (!r.ok) throw new Error("setup failed");

    const added = absorbStep(db, r.step.id);
    expect(added?.learned_from_item_id).toBeNull();
  });
});
