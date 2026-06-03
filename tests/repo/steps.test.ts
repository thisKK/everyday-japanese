import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initSchema, seedLanguages, migrate } from "../../lib/db";
import {
  getLanguage,
  getStep,
  insertStep,
  recentSteps,
  markAbsorbed,
  countAbsorbedSteps,
} from "../../lib/repo/steps";
import type { StepResult } from "../../lib/types";

let db: Database.Database;

const sample: StepResult = {
  type: "extend",
  anchor_item_id: 1,
  result_text: "こんにちは、みんな",
  result_reading: "konnichiwa, minna",
  result_translation: "hello, everyone",
  new_word: "みんな",
  new_word_reading: "minna",
  new_word_meaning: "everyone",
  explanation: "Adding みんな naturally greets a group.",
  category: "general",
};

beforeEach(() => {
  db = new Database(":memory:");
  initSchema(db);
  migrate(db);
  seedLanguages(db);
});

describe("steps repo", () => {
  it("inserts a step and returns it with absorbed=0", () => {
    const step = insertStep(db, {
      ...sample,
      language_id: 1,
      step_date: "2026-05-31",
    });
    expect(step.id).toBeGreaterThan(0);
    expect(step.absorbed).toBe(0);
    expect(step.result_text).toBe("こんにちは、みんな");
  });

  it("lists recent steps most-recent last, limited", () => {
    insertStep(db, {
      ...sample,
      result_text: "A",
      language_id: 1,
      step_date: "2026-05-29",
    });
    insertStep(db, {
      ...sample,
      result_text: "B",
      language_id: 1,
      step_date: "2026-05-30",
    });
    insertStep(db, {
      ...sample,
      result_text: "C",
      language_id: 1,
      step_date: "2026-05-31",
    });
    const recent = recentSteps(db, 1, 2);
    expect(recent.map((s) => s.result_text)).toEqual(["B", "C"]);
  });

  it("marks a step absorbed", () => {
    const step = insertStep(db, {
      ...sample,
      language_id: 1,
      step_date: "2026-05-31",
    });
    markAbsorbed(db, step.id);
    expect(getStep(db, step.id)?.absorbed).toBe(1);
  });

  it("looks up a language by id", () => {
    expect(getLanguage(db, 1)?.code).toBe("ja");
  });

  it("persists the step category", () => {
    const step = insertStep(db, baseStep());
    expect(step.category).toBe("feelings");
  });

  it("counts only absorbed steps for the language", () => {
    const a = insertStep(db, baseStep({ new_word: "好き" }));
    insertStep(db, baseStep({ new_word: "犬", new_word_meaning: "dog" }));
    expect(countAbsorbedSteps(db, 1)).toBe(0);
    markAbsorbed(db, a.id);
    expect(countAbsorbedSteps(db, 1)).toBe(1);
  });
});

function baseStep(overrides: Partial<Parameters<typeof insertStep>[1]> = {}) {
  return {
    language_id: 1,
    step_date: "2026-05-31",
    type: "branch" as const,
    anchor_item_id: 1,
    result_text: "猫が好き",
    result_reading: "neko ga suki",
    result_translation: "I like cats",
    new_word: "好き",
    new_word_reading: "suki",
    new_word_meaning: "to like",
    explanation: "Express liking something.",
    category: "feelings",
    ...overrides,
  };
}
