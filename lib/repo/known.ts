import type { DB } from "../db";
import type { KnownItem } from "../types";

export interface CreateKnownInput {
  language_id: number;
  term: string;
  reading: string;
  meaning: string;
  source: "manual" | "expansion";
  category?: string;
  learned_from_item_id?: number | null;
}

export interface UpdateKnownInput {
  term: string;
  reading: string;
  meaning: string;
}

export function listKnown(db: DB, languageId: number): KnownItem[] {
  return db
    .prepare(
      "SELECT * FROM known_items WHERE language_id = ? ORDER BY created_at ASC, id ASC",
    )
    .all(languageId) as KnownItem[];
}

export function getKnown(db: DB, id: number): KnownItem | null {
  return (
    (db.prepare("SELECT * FROM known_items WHERE id = ?").get(id) as
      | KnownItem
      | undefined) ?? null
  );
}

export function createKnown(db: DB, input: CreateKnownInput): KnownItem {
  // The known list is deduped on (language_id, term): if the term already
  // exists for this language, return the existing row instead of inserting.
  const existing = db
    .prepare("SELECT * FROM known_items WHERE language_id = ? AND term = ?")
    .get(input.language_id, input.term) as KnownItem | undefined;
  if (existing) return existing;
  const info = db
    .prepare(
      `INSERT INTO known_items
        (language_id, term, reading, meaning, source, category, learned_from_item_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.language_id,
      input.term,
      input.reading,
      input.meaning,
      input.source,
      input.category ?? "general",
      input.learned_from_item_id ?? null,
    );
  return getKnown(db, Number(info.lastInsertRowid)) as KnownItem;
}

export function updateKnown(
  db: DB,
  id: number,
  input: UpdateKnownInput,
): KnownItem | null {
  const info = db
    .prepare(
      "UPDATE known_items SET term = ?, reading = ?, meaning = ? WHERE id = ?",
    )
    .run(input.term, input.reading, input.meaning, id);
  if (info.changes === 0) return null;
  return getKnown(db, id);
}

export function deleteKnown(db: DB, id: number): boolean {
  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE known_items SET learned_from_item_id = NULL WHERE learned_from_item_id = ?",
    ).run(id);
    return db.prepare("DELETE FROM known_items WHERE id = ?").run(id);
  });
  const info = tx();
  return info.changes > 0;
}
