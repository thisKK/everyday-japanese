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
});
