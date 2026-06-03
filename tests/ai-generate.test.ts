import { describe, it, expect } from "vitest";
import { generateStep, type AiClient } from "../lib/ai";
import { ja } from "../lib/lang/ja";
import type { KnownItem } from "../lib/types";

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

const validJson = JSON.stringify({
  type: "extend",
  anchor_item_id: 1,
  result_text: "こんにちは、みんな",
  result_reading: "konnichiwa, minna",
  result_translation: "hello, everyone",
  new_word: "みんな",
  new_word_reading: "minna",
  new_word_meaning: "everyone",
  explanation: "Greets a group.",
});

describe("generateStep", () => {
  it("returns the parsed step on a valid response", async () => {
    const client: AiClient = { generate: async () => validJson };
    const r = await generateStep(client, known, [], ja);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.new_word).toBe("みんな");
  });

  it("returns an error when the client throws", async () => {
    const client: AiClient = {
      generate: async () => {
        throw new Error("network down");
      },
    };
    const r = await generateStep(client, known, [], ja);
    expect(r.ok).toBe(false);
  });

  it("returns an error on a malformed response", async () => {
    const client: AiClient = { generate: async () => "not json" };
    const r = await generateStep(client, known, [], ja);
    expect(r.ok).toBe(false);
  });
});
