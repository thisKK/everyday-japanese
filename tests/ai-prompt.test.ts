import { describe, it, expect } from "vitest";
import { buildPrompt } from "../lib/ai";
import { ja } from "../lib/lang/ja";
import type { KnownItem, Step } from "../lib/types";

const known: KnownItem[] = [
  {
    id: 1,
    language_id: 1,
    term: "こんにちは",
    reading: "konnichiwa",
    meaning: "hello",
    source: "manual",
    category: "general",
    learned_from_item_id: null,
    created_at: "2026-05-31",
  },
];

const recent: Step[] = [];

describe("buildPrompt", () => {
  it("includes known terms, the one-new-word rule, and JSON instruction", () => {
    const prompt = buildPrompt(known, recent, ja);
    expect(prompt).toContain("こんにちは");
    expect(prompt).toContain("EXACTLY ONE");
    expect(prompt.toLowerCase()).toContain("json");
    expect(prompt).toContain("Rōmaji");
  });

  it("notes when there is no recent chain", () => {
    const prompt = buildPrompt(known, recent, ja);
    expect(prompt).toContain("(none yet)");
  });

  it("favors branching to a fresh everyday theme", () => {
    const prompt = buildPrompt(known, recent, ja);
    expect(prompt.toLowerCase()).toContain("branch");
    expect(prompt).toMatch(/theme/i);
  });

  it("forbids reusing an already-known word as the new word", () => {
    const prompt = buildPrompt(known, recent, ja);
    expect(prompt).toMatch(/must not already/i);
    expect(prompt).toMatch(/genuinely new/i);
  });

  it("asks the explanation to teach the new word", () => {
    const prompt = buildPrompt(known, recent, ja);
    expect(prompt).toMatch(/explanation/i);
    expect(prompt).toMatch(/when and how to use/i);
  });

  it("asks the model to choose a category and include it in the JSON", () => {
    const prompt = buildPrompt(
      [
        {
          id: 1,
          language_id: 1,
          term: "猫",
          reading: "neko",
          meaning: "cat",
          source: "manual",
          category: "general",
          learned_from_item_id: null,
          created_at: "2026-05-31",
        },
      ],
      [],
      ja,
    );
    expect(prompt).toContain('"category"');
    expect(prompt.toLowerCase()).toContain("category");
  });
});
