import { describe, it, expect } from "vitest";
import { parseStepResponse } from "../lib/ai";

const valid = JSON.stringify({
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

describe("parseStepResponse", () => {
  it("parses a valid JSON object", () => {
    const r = parseStepResponse(valid);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.new_word).toBe("みんな");
  });

  it("parses JSON wrapped in markdown code fences", () => {
    const r = parseStepResponse("```json\n" + valid + "\n```");
    expect(r.ok).toBe(true);
  });

  it("rejects a missing required field", () => {
    const obj = JSON.parse(valid);
    delete obj.new_word;
    const r = parseStepResponse(JSON.stringify(obj));
    expect(r.ok).toBe(false);
  });

  it("accepts a missing reading, defaulting it to an empty string", () => {
    const obj = JSON.parse(valid);
    delete obj.result_reading;
    delete obj.new_word_reading;
    const r = parseStepResponse(JSON.stringify(obj));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.result_reading).toBe("");
      expect(r.value.new_word_reading).toBe("");
    }
  });

  it("rejects an invalid type value", () => {
    const obj = JSON.parse(valid);
    obj.type = "rewrite";
    const r = parseStepResponse(JSON.stringify(obj));
    expect(r.ok).toBe(false);
  });

  it("rejects non-JSON text", () => {
    const r = parseStepResponse("Sorry, I cannot do that.");
    expect(r.ok).toBe(false);
  });

  it("rejects a JSON array", () => {
    const r = parseStepResponse("[1, 2, 3]");
    expect(r.ok).toBe(false);
  });

  it("rejects a non-integer anchor_item_id", () => {
    const obj = JSON.parse(valid);
    obj.anchor_item_id = 1.5;
    const r = parseStepResponse(JSON.stringify(obj));
    expect(r.ok).toBe(false);
  });

  it("extracts JSON preceded by prose", () => {
    const r = parseStepResponse("Sure! Here you go:\n" + valid);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.new_word).toBe("みんな");
  });

  it("parses a provided category, lowercased and trimmed", () => {
    const json = JSON.stringify({
      type: "branch",
      anchor_item_id: 1,
      result_text: "猫が好き",
      result_reading: "neko ga suki",
      result_translation: "I like cats",
      new_word: "好き",
      new_word_reading: "suki",
      new_word_meaning: "to like",
      explanation: "Express liking.",
      category: "  Feelings ",
    });
    const r = parseStepResponse(json);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.category).toBe("feelings");
  });

  it("defaults category to general when missing", () => {
    const json = JSON.stringify({
      type: "branch",
      anchor_item_id: 1,
      result_text: "猫が好き",
      result_reading: "neko ga suki",
      result_translation: "I like cats",
      new_word: "好き",
      new_word_reading: "suki",
      new_word_meaning: "to like",
      explanation: "Express liking.",
    });
    const r = parseStepResponse(json);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.category).toBe("general");
  });
});
