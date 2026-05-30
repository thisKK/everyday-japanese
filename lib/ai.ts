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
- Keep the result short and natural — no long or advanced sentences.
- Use only words the learner already knows plus the one new word.
- Mostly choose "extend"; occasionally choose "branch" to reuse a known word freshly.
- "anchor_item_id" must be the id of the known item you built upon (use the closest match; 0 if none).
- The reading uses ${pack.readingLabel}.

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
  "explanation": string
}`;
}
