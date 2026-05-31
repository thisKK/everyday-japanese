import type { DB } from "./db";
import type { AiClient } from "./ai";
import type { KnownItem, Step } from "./types";
import type { LanguagePack } from "./lang/types";
import { generateStep } from "./ai";
import { getLanguagePack } from "./lang";
import { listKnown, createKnown, getKnown } from "./repo/known";
import {
  recentSteps,
  insertStep,
  getStep,
  markAbsorbed,
  getLanguage,
} from "./repo/steps";

const RECENT_LIMIT = 6;

export type RunStepResult =
  | { ok: true; step: Step }
  | { ok: false; error: string };

export async function runStep(
  db: DB,
  client: AiClient,
  languageId: number,
  today: string,
): Promise<RunStepResult> {
  const lang = getLanguage(db, languageId);
  if (!lang) return { ok: false, error: "Unknown language." };
  let pack: LanguagePack;
  try {
    pack = getLanguagePack(lang.code);
  } catch {
    return { ok: false, error: `No language pack for '${lang.code}'.` };
  }

  const known = listKnown(db, languageId);
  if (known.length === 0) {
    return {
      ok: false,
      error: "Add at least one known word before generating a step.",
    };
  }
  const recent = recentSteps(db, languageId, RECENT_LIMIT);

  const result = await generateStep(client, known, recent, pack);
  if (!result.ok) return { ok: false, error: result.error };

  const step = insertStep(db, {
    ...result.value,
    language_id: languageId,
    step_date: today,
  });
  return { ok: true, step };
}

export function absorbStep(db: DB, stepId: number): KnownItem | null {
  const step = getStep(db, stepId);
  if (!step) return null;
  if (step.absorbed === 1) return null;
  const item = createKnown(db, {
    language_id: step.language_id,
    term: step.new_word,
    reading: step.new_word_reading,
    meaning: step.new_word_meaning,
    source: "expansion",
    category: step.category,
    learned_from_item_id: step.anchor_item_id > 0 ? step.anchor_item_id : null,
  });
  markAbsorbed(db, stepId);
  return item;
}

export { getKnown };
