import type { KnownItem, Step, StepResult } from "./types";
import type { LanguagePack } from "./lang/types";

export function buildPrompt(
  known: KnownItem[],
  recent: Step[],
  pack: LanguagePack,
): string {
  const knownList = known
    .map((k) => `- ${k.term} (${k.reading}) = ${k.meaning}`)
    .join("\n");

  const chain =
    recent.length === 0
      ? "(none yet)"
      : recent
          .map(
            (s) =>
              `- ${s.result_text} (${s.result_reading}) = ${s.result_translation}`,
          )
          .join("\n");

  return `You are a patient ${pack.name} tutor helping a learner grow their language one tiny step at a time.

${pack.promptHints}

Words and phrases the learner already knows:
${knownList}

Recent steps (oldest first; the last line is the current growing phrase):
${chain}

Produce the next single step. Choose one of:
- "extend": take the current growing phrase (or a known phrase) and make it slightly longer and more natural by adding EXACTLY ONE new word.
- "branch": take a single word the learner already knows and use it in a NEW short, natural sentence that introduces EXACTLY ONE new word.

Rules:
- Add EXACTLY ONE new word. It must be common, simple, and beginner-friendly.
- The new word MUST NOT already appear in the learner's known list above — pick a genuinely new word.
- Prefer "branch": reuse a single word the learner already knows in a NEW short, natural sentence on a different everyday theme (food, family, weather, time, shopping, feelings, places). Choose "extend" only occasionally, and never let the growing phrase exceed about 8 words.
- Avoid repeating the recent steps shown above — choose a fresh angle or theme.
- Keep the result short and natural — no long or advanced sentences.
- Use only words the learner already knows plus the one new word.
- "anchor_item_id" must be the id of the known item you built upon (use the closest match; 0 if none).
- The reading uses ${pack.readingLabel}.
- "explanation" must teach the new word itself: what it means, when and how to use it, any nuance, and one tiny extra example sentence using it. Do not just describe how the sentence was assembled.
- "category" must be a single short, lowercase topic for the new word — one of: food, family, travel, time, weather, shopping, feelings, places, work, school, body, animals, numbers, general. Pick the best fit; use "general" only if nothing fits.
- Fill in EVERY field with a non-empty value. Always provide the ${pack.readingLabel} reading for both "result_reading" and "new_word_reading" — never leave a reading blank.

Respond with ONLY a JSON object, no markdown, in exactly this shape:
{
  "type": "extend" | "branch",
  "anchor_item_id": number,
  "result_text": string,
  "result_reading": string,
  "result_translation": string,
  "new_word": string,
  "new_word_reading": string,
  "new_word_meaning": string,
  "explanation": string,
  "category": string
}`;
}

export type ParseResult =
  | { ok: true; value: StepResult }
  | { ok: false; error: string };

// Essential content the app cannot meaningfully display without.
const REQUIRED_STRING_FIELDS: (keyof StepResult)[] = [
  "result_text",
  "result_translation",
  "new_word",
  "new_word_meaning",
  "explanation",
];

// Phonetic readings (result_reading, new_word_reading) are supplementary: if the
// model omits one, default it to "" via asString rather than failing the whole
// step (the prompt asks for them, but we don't hard-depend on them).
function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

// Best-effort extraction of a JSON object from model output. Handles markdown
// code fences and leading/trailing prose. Known limitation: the brace-scan uses
// lastIndexOf("}"), so a stray "}" in trailing prose can yield invalid JSON and a
// false-negative parse — callers treat that as a normal failure and surface an error.
function extractJson(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start)
    return text.slice(start, end + 1);
  return text.trim();
}

export function parseStepResponse(text: string): ParseResult {
  let obj: any;
  try {
    obj = JSON.parse(extractJson(text));
  } catch {
    return { ok: false, error: "Response was not valid JSON." };
  }
  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) {
    return { ok: false, error: "Response was not a JSON object." };
  }
  if (obj.type !== "extend" && obj.type !== "branch") {
    return { ok: false, error: "Field 'type' must be 'extend' or 'branch'." };
  }
  if (!Number.isInteger(obj.anchor_item_id)) {
    return { ok: false, error: "Field 'anchor_item_id' must be an integer." };
  }
  for (const f of REQUIRED_STRING_FIELDS) {
    if (typeof obj[f] !== "string" || obj[f].trim() === "") {
      return { ok: false, error: `Field '${f}' must be a non-empty string.` };
    }
  }
  const value: StepResult = {
    type: obj.type,
    anchor_item_id: obj.anchor_item_id,
    result_text: obj.result_text,
    result_reading: asString(obj.result_reading),
    result_translation: obj.result_translation,
    new_word: obj.new_word,
    new_word_reading: asString(obj.new_word_reading),
    new_word_meaning: obj.new_word_meaning,
    explanation: obj.explanation,
    category:
      typeof obj.category === "string" && obj.category.trim() !== ""
        ? obj.category.trim().toLowerCase()
        : "general",
  };
  return { ok: true, value };
}

export interface AiClient {
  generate(prompt: string): Promise<string>;
}

export async function generateStep(
  client: AiClient,
  known: KnownItem[],
  recent: Step[],
  pack: LanguagePack,
): Promise<ParseResult> {
  let text: string;
  try {
    text = await client.generate(buildPrompt(known, recent, pack));
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { ok: false, error: `AI request failed: ${message}` };
  }
  return parseStepResponse(text);
}
