import type { DB } from "./db";
import type { KnownItem } from "./types";
import { listKnown } from "./repo/known";
import { countAbsorbedSteps } from "./repo/steps";

export interface UniverseEdge {
  source: number;
  target: number;
}

export interface CoreMetrics {
  wordsKnown: number;
  phrases: number;
  addedThisWeek: number;
  coverage: { label: string; target: number; percent: number };
}

export interface Universe {
  nodes: KnownItem[];
  edges: UniverseEdge[];
  metrics: CoreMetrics;
}

const MILESTONES = [
  { label: "N5", target: 800 },
  { label: "N4", target: 1500 },
  { label: "N3", target: 3700 },
  { label: "N2", target: 6000 },
  { label: "N1", target: 10000 },
];

export function coverageFor(wordsKnown: number): CoreMetrics["coverage"] {
  const milestone =
    MILESTONES.find((m) => wordsKnown < m.target) ??
    MILESTONES[MILESTONES.length - 1];
  const percent = Math.min(
    100,
    Math.round((wordsKnown / milestone.target) * 100),
  );
  return { label: milestone.label, target: milestone.target, percent };
}

/** `now` is an ISO date string (YYYY-MM-DD) so the metric is deterministic in tests. */
export function computeMetrics(
  db: DB,
  languageId: number,
  now: string,
): CoreMetrics {
  const nodes = listKnown(db, languageId);
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - 7);
  const cutoffDate = cutoff.toISOString().slice(0, 10);

  const recent = db
    .prepare(
      "SELECT COUNT(*) AS c FROM known_items WHERE language_id = ? AND date(created_at) >= ?",
    )
    .get(languageId, cutoffDate) as { c: number };

  return {
    wordsKnown: nodes.length,
    phrases: countAbsorbedSteps(db, languageId),
    addedThisWeek: recent.c,
    coverage: coverageFor(nodes.length),
  };
}

export function buildUniverse(
  db: DB,
  languageId: number,
  now: string,
): Universe {
  const nodes = listKnown(db, languageId);
  const edges: UniverseEdge[] = nodes
    .filter((n) => n.learned_from_item_id != null)
    .map((n) => ({ source: n.id, target: n.learned_from_item_id as number }));
  const metrics = computeMetrics(db, languageId, now);
  return { nodes, edges, metrics };
}

/**
 * One-time, deterministic backfill: for each absorbed step with a real anchor,
 * link the known item it produced (term === new_word) to that anchor, but only
 * if it has no lineage parent yet. Returns the number of rows updated. Safe to
 * re-run (the IS NULL guard makes it idempotent).
 */
export function backfillEdges(db: DB, languageId: number): number {
  const steps = db
    .prepare(
      "SELECT anchor_item_id, new_word FROM steps WHERE language_id = ? AND absorbed = 1",
    )
    .all(languageId) as { anchor_item_id: number; new_word: string }[];

  let updated = 0;
  const tx = db.transaction(() => {
    for (const s of steps) {
      if (s.anchor_item_id <= 0) continue;
      const info = db
        .prepare(
          `UPDATE known_items
             SET learned_from_item_id = ?
           WHERE language_id = ? AND term = ? AND learned_from_item_id IS NULL`,
        )
        .run(s.anchor_item_id, languageId, s.new_word);
      updated += info.changes;
    }
  });
  tx();
  return updated;
}
