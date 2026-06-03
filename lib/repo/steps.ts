import type { DB } from "../db";
import type { Step, StepResult } from "../types";

export interface Language {
  id: number;
  code: string;
  name: string;
}

export interface InsertStepInput extends StepResult {
  language_id: number;
  step_date: string;
}

export function getLanguage(db: DB, id: number): Language | null {
  return (
    (db.prepare("SELECT * FROM languages WHERE id = ?").get(id) as
      | Language
      | undefined) ?? null
  );
}

export function getStep(db: DB, id: number): Step | null {
  return (
    (db.prepare("SELECT * FROM steps WHERE id = ?").get(id) as
      | Step
      | undefined) ?? null
  );
}

export function insertStep(db: DB, input: InsertStepInput): Step {
  const info = db
    .prepare(
      `INSERT INTO steps
        (language_id, step_date, type, anchor_item_id, result_text, result_reading,
         result_translation, new_word, new_word_reading, new_word_meaning, explanation, category)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.language_id,
      input.step_date,
      input.type,
      input.anchor_item_id,
      input.result_text,
      input.result_reading,
      input.result_translation,
      input.new_word,
      input.new_word_reading,
      input.new_word_meaning,
      input.explanation,
      input.category,
    );
  return getStep(db, Number(info.lastInsertRowid)) as Step;
}

/** Returns up to `limit` steps for the language, ordered oldest -> newest. */
export function recentSteps(db: DB, languageId: number, limit: number): Step[] {
  const rows = db
    .prepare(
      "SELECT * FROM steps WHERE language_id = ? ORDER BY id DESC LIMIT ?",
    )
    .all(languageId, limit) as Step[];
  return rows.reverse();
}

export function markAbsorbed(db: DB, id: number): void {
  db.prepare("UPDATE steps SET absorbed = 1 WHERE id = ?").run(id);
}

export function countAbsorbedSteps(db: DB, languageId: number): number {
  const row = db
    .prepare(
      "SELECT COUNT(*) AS c FROM steps WHERE language_id = ? AND absorbed = 1",
    )
    .get(languageId) as { c: number };
  return row.c;
}
