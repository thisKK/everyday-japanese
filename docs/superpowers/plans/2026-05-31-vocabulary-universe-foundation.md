# Vocabulary Universe — Data & API Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the data model, derivation logic, and `/api/universe` endpoint that let the frontend render vocabulary as a living, clustered, connected universe — without changing any existing behaviour.

**Architecture:** Additive, additive, additive. Two nullable-ish columns on `known_items` (`category`, `learned_from_item_id`) carried through the existing AI → step → absorb pipeline. New pure functions in `lib/universe.ts` assemble nodes/edges/metrics from repo reads. A new thin `GET /api/universe` route exposes them. All logic is unit-tested with an in-memory SQLite DB and a fake `AiClient`, exactly like the existing suite.

**Tech Stack:** TypeScript, Next.js 15 (App Router), React 19, better-sqlite3, @anthropic-ai/sdk, Vitest.

**Prerequisite reading:** `docs/superpowers/specs/2026-05-31-vocabulary-universe-frontend-design.md` (§5 Data Model, §6 Graph Model, §7 API, §8 Language Core).

---

## File Structure

| File                        | Change        | Responsibility                                                                              |
| --------------------------- | ------------- | ------------------------------------------------------------------------------------------- |
| `lib/types.ts`              | Modify        | Add `category` + `learned_from_item_id` to `KnownItem`; `category` to `Step` & `StepResult` |
| `lib/db.ts`                 | Modify        | `migrate()` adds the new columns (guarded, idempotent)                                      |
| `lib/repo/known.ts`         | Modify        | `createKnown` accepts `category` + `learned_from_item_id`; `deleteKnown` re-roots children  |
| `lib/repo/steps.ts`         | Modify        | `insertStep` persists `category`; add `countAbsorbedSteps`                                  |
| `lib/ai.ts`                 | Modify        | Prompt requests a `category`; `parseStepResponse` parses it (defaults to `general`)         |
| `lib/service.ts`            | Modify        | `absorbStep` writes `category` + `learned_from_item_id` from the step                       |
| `lib/universe.ts`           | Create        | `coverageFor`, `computeMetrics`, `buildUniverse`, `backfillEdges` (pure-ish)                |
| `app/api/universe/route.ts` | Create        | `GET` → `{ nodes, edges, metrics }`                                                         |
| `app/api/known/route.ts`    | Modify        | `POST` accepts optional `category`                                                          |
| `tests/**`                  | Create/Modify | Tests mirroring each change                                                                 |

**Type contracts used across tasks (defined in Task 1, referenced later):**

```ts
// lib/types.ts
export interface KnownItem {
  id: number;
  language_id: number;
  term: string;
  reading: string;
  meaning: string;
  source: "manual" | "expansion";
  category: string; // NEW — semantic topic, default "general"
  learned_from_item_id: number | null; // NEW — lineage parent; null for roots
  created_at: string;
}

// lib/universe.ts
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
```

---

## Task 1: Extend shared types

**Files:**

- Modify: `lib/types.ts`

- [ ] **Step 1: Add the new fields to `KnownItem`, `Step`, and `StepResult`**

In `lib/types.ts`, update `KnownItem` to add `category` and `learned_from_item_id` (place them right before `created_at`):

```ts
export interface KnownItem {
  id: number;
  language_id: number;
  term: string;
  reading: string;
  meaning: string;
  source: "manual" | "expansion";
  category: string;
  learned_from_item_id: number | null;
  created_at: string;
}
```

Add `category: string;` to `Step` (right before `absorbed`):

```ts
export interface Step {
  id: number;
  language_id: number;
  step_date: string;
  type: "extend" | "branch";
  anchor_item_id: number;
  result_text: string;
  result_reading: string;
  result_translation: string;
  new_word: string;
  new_word_reading: string;
  new_word_meaning: string;
  explanation: string;
  category: string;
  absorbed: 0 | 1;
  created_at: string;
}
```

Add `category: string;` to `StepResult` (at the end of the interface):

```ts
export interface StepResult {
  type: "extend" | "branch";
  anchor_item_id: number;
  result_text: string;
  result_reading: string;
  result_translation: string;
  new_word: string;
  new_word_reading: string;
  new_word_meaning: string;
  explanation: string;
  category: string;
}
```

- [ ] **Step 2: Verify the project still type-checks at the type level**

Run: `npx tsc --noEmit`
Expected: Compile errors ONLY in files we will fix in later tasks (`lib/ai.ts`, `lib/repo/steps.ts`, `lib/service.ts`, and tests that build `StepResult`/`KnownItem` literals). This confirms the type change is being picked up. Do not fix them yet.

- [ ] **Step 3: Commit**

```bash
git add lib/types.ts
git commit -m "feat(types): add category and learned_from_item_id to the model"
```

---

## Task 2: Migration adds the new columns (idempotent)

**Files:**

- Modify: `lib/db.ts`
- Test: `tests/db.test.ts`

- [ ] **Step 1: Write the failing test**

Add to `tests/db.test.ts` inside the `describe("db schema & seed", ...)` block:

```ts
it("migrate adds category and learned_from_item_id columns, idempotently", () => {
  const db = freshDb();
  seedKnown(db);
  migrate(db);
  migrate(db); // second run must not throw

  const cols = db.prepare("PRAGMA table_info(known_items)").all() as {
    name: string;
  }[];
  const names = cols.map((c) => c.name);
  expect(names).toContain("category");
  expect(names).toContain("learned_from_item_id");

  const stepCols = db.prepare("PRAGMA table_info(steps)").all() as {
    name: string;
  }[];
  expect(stepCols.map((c) => c.name)).toContain("category");

  // existing rows get the default category
  const row = db.prepare("SELECT category FROM known_items LIMIT 1").get() as {
    category: string;
  };
  expect(row.category).toBe("general");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/db.test.ts -t "migrate adds category"`
Expected: FAIL — `names` does not contain `"category"`.

- [ ] **Step 3: Implement the migration**

In `lib/db.ts`, add a `hasColumn` helper above `migrate`, and extend `migrate()`:

```ts
function hasColumn(db: DB, table: string, column: string): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as {
    name: string;
  }[];
  return rows.some((r) => r.name === column);
}

export function migrate(db: DB): void {
  // Collapse any duplicate known_items, keeping the lowest id per
  // (language_id, term) so existing steps.anchor_item_id references stay valid.
  db.exec(`
    DELETE FROM known_items
    WHERE id NOT IN (
      SELECT MIN(id) FROM known_items GROUP BY language_id, term
    );
  `);
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_known_items_lang_term ON known_items(language_id, term);",
  );

  // Vocabulary Universe columns (additive, idempotent).
  if (!hasColumn(db, "known_items", "category")) {
    db.exec(
      "ALTER TABLE known_items ADD COLUMN category TEXT NOT NULL DEFAULT 'general';",
    );
  }
  if (!hasColumn(db, "known_items", "learned_from_item_id")) {
    db.exec(
      "ALTER TABLE known_items ADD COLUMN learned_from_item_id INTEGER REFERENCES known_items(id);",
    );
  }
  if (!hasColumn(db, "steps", "category")) {
    db.exec(
      "ALTER TABLE steps ADD COLUMN category TEXT NOT NULL DEFAULT 'general';",
    );
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/db.test.ts`
Expected: PASS (all db tests).

- [ ] **Step 5: Commit**

```bash
git add lib/db.ts tests/db.test.ts
git commit -m "feat(db): migrate adds category and learned_from_item_id columns"
```

---

## Task 3: known repo carries category + lineage; delete re-roots children

**Files:**

- Modify: `lib/repo/known.ts`
- Test: `tests/repo/known.test.ts`

- [ ] **Step 1: Write the failing tests**

Add to `tests/repo/known.test.ts` inside the `describe("known repo", ...)` block:

```ts
it("stores category and learned_from_item_id, defaulting category to general", () => {
  const parent = createKnown(db, {
    language_id: 1,
    term: "猫",
    reading: "neko",
    meaning: "cat",
    source: "manual",
  });
  expect(parent.category).toBe("general");
  expect(parent.learned_from_item_id).toBeNull();

  const child = createKnown(db, {
    language_id: 1,
    term: "好き",
    reading: "suki",
    meaning: "to like",
    source: "expansion",
    category: "feelings",
    learned_from_item_id: parent.id,
  });
  expect(child.category).toBe("feelings");
  expect(child.learned_from_item_id).toBe(parent.id);
});

it("re-roots children when their parent is deleted", () => {
  const parent = createKnown(db, {
    language_id: 1,
    term: "水",
    reading: "mizu",
    meaning: "water",
    source: "manual",
  });
  const child = createKnown(db, {
    language_id: 1,
    term: "お水",
    reading: "omizu",
    meaning: "water (polite)",
    source: "expansion",
    learned_from_item_id: parent.id,
  });

  expect(deleteKnown(db, parent.id)).toBe(true);
  const reloaded = getKnown(db, child.id);
  expect(reloaded?.learned_from_item_id).toBeNull();
});
```

Also add `getKnown` to the import at the top of the file:

```ts
import {
  listKnown,
  createKnown,
  updateKnown,
  deleteKnown,
  getKnown,
} from "../../lib/repo/known";
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/repo/known.test.ts -t "category"`
Expected: FAIL — `parent.category` is `undefined` (column not written by `createKnown`).

- [ ] **Step 3: Implement repo changes**

In `lib/repo/known.ts`, extend `CreateKnownInput`:

```ts
export interface CreateKnownInput {
  language_id: number;
  term: string;
  reading: string;
  meaning: string;
  source: "manual" | "expansion";
  category?: string;
  learned_from_item_id?: number | null;
}
```

Replace the INSERT inside `createKnown` (keep the existing dedupe-returns-existing block above it unchanged):

```ts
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
```

Replace `deleteKnown` so it re-roots children first, in one transaction:

```ts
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/repo/known.test.ts`
Expected: PASS (all known-repo tests).

- [ ] **Step 5: Commit**

```bash
git add lib/repo/known.ts tests/repo/known.test.ts
git commit -m "feat(known): persist category and lineage; re-root children on delete"
```

---

## Task 4: steps repo persists category; count absorbed steps

**Files:**

- Modify: `lib/repo/steps.ts`
- Test: `tests/repo/steps.test.ts`

- [ ] **Step 1: Write the failing tests**

Add to `tests/repo/steps.test.ts`. First ensure the imports include `insertStep` and `countAbsorbedSteps`:

```ts
import {
  getLanguage,
  getStep,
  insertStep,
  recentSteps,
  markAbsorbed,
  countAbsorbedSteps,
} from "../../lib/repo/steps";
```

Then add tests inside the existing `describe(...)` block. (The `baseStep` helper below builds a valid `InsertStepInput`; if the file already has a similar helper, reuse it and just add the two `it(...)` blocks.)

```ts
function baseStep(overrides: Partial<Parameters<typeof insertStep>[1]> = {}) {
  return {
    language_id: 1,
    step_date: "2026-05-31",
    type: "branch" as const,
    anchor_item_id: 1,
    result_text: "猫が好き",
    result_reading: "neko ga suki",
    result_translation: "I like cats",
    new_word: "好き",
    new_word_reading: "suki",
    new_word_meaning: "to like",
    explanation: "Express liking something.",
    category: "feelings",
    ...overrides,
  };
}

it("persists the step category", () => {
  const step = insertStep(db, baseStep());
  expect(step.category).toBe("feelings");
});

it("counts only absorbed steps for the language", () => {
  const a = insertStep(db, baseStep({ new_word: "好き" }));
  insertStep(db, baseStep({ new_word: "犬", new_word_meaning: "dog" }));
  expect(countAbsorbedSteps(db, 1)).toBe(0);
  markAbsorbed(db, a.id);
  expect(countAbsorbedSteps(db, 1)).toBe(1);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/repo/steps.test.ts -t "category"`
Expected: FAIL — `step.category` is `undefined` / `countAbsorbedSteps` is not exported.

- [ ] **Step 3: Implement repo changes**

In `lib/repo/steps.ts`, update the INSERT in `insertStep` to include `category`:

```ts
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
```

Add at the end of the file:

```ts
export function countAbsorbedSteps(db: DB, languageId: number): number {
  const row = db
    .prepare(
      "SELECT COUNT(*) AS c FROM steps WHERE language_id = ? AND absorbed = 1",
    )
    .get(languageId) as { c: number };
  return row.c;
}
```

(`InsertStepInput extends StepResult`, so it now requires `category` automatically — no other change needed.)

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/repo/steps.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/repo/steps.ts tests/repo/steps.test.ts
git commit -m "feat(steps): persist step category; add countAbsorbedSteps"
```

---

## Task 5: AI prompt requests a category; parser reads it

**Files:**

- Modify: `lib/ai.ts`
- Test: `tests/ai-parse.test.ts`, `tests/ai-prompt.test.ts`

- [ ] **Step 1: Write the failing parser tests**

Add to `tests/ai-parse.test.ts`:

```ts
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
```

Confirm the top of `tests/ai-parse.test.ts` imports `parseStepResponse` (it should already).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/ai-parse.test.ts -t "category"`
Expected: FAIL — `r.value.category` is `undefined`.

- [ ] **Step 3: Implement the parser change**

In `lib/ai.ts`, inside `parseStepResponse`, add `category` to the returned `value` object (category is supplementary, like the readings — never fail the step over it):

```ts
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
```

- [ ] **Step 4: Write the failing prompt test**

Add to `tests/ai-prompt.test.ts` (it builds a prompt and asserts on its text — match the existing style in that file):

```ts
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
```

Ensure the imports at the top include `buildPrompt` and `ja` (`import { ja } from "../lib/lang/ja";`).

- [ ] **Step 5: Run prompt test to verify it fails**

Run: `npx vitest run tests/ai-prompt.test.ts -t "category"`
Expected: FAIL — prompt does not contain `"category"`.

- [ ] **Step 6: Implement the prompt change**

In `lib/ai.ts` `buildPrompt`, add a rule to the `Rules:` list (after the explanation rule):

```
- "category" must be a single short, lowercase topic for the new word — one of: food, family, travel, time, weather, shopping, feelings, places, work, school, body, animals, numbers, general. Pick the best fit; use "general" only if nothing fits.
```

And add the `category` field to the JSON shape at the end of the prompt:

```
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
}
```

- [ ] **Step 7: Run both AI test files to verify they pass**

Run: `npx vitest run tests/ai-parse.test.ts tests/ai-prompt.test.ts`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add lib/ai.ts tests/ai-parse.test.ts tests/ai-prompt.test.ts
git commit -m "feat(ai): request and parse a semantic category per step"
```

---

## Task 6: absorbStep writes category + lineage

**Files:**

- Modify: `lib/service.ts`
- Test: `tests/service.test.ts`

- [ ] **Step 1: Write the failing test**

Add to `tests/service.test.ts`. Use a branch step whose `anchor_item_id` is a real seeded word (id 1) and whose `new_word` is genuinely new:

```ts
it("absorb records the step's category and lineage on the new word", async () => {
  const json = JSON.stringify({
    type: "branch",
    anchor_item_id: 1,
    result_text: "みんな、元気",
    result_reading: "minna, genki",
    result_translation: "everyone, healthy",
    new_word: "犬",
    new_word_reading: "inu",
    new_word_meaning: "dog",
    explanation: "Talk about a dog.",
    category: "animals",
  });
  const client: AiClient = { generate: async () => json };
  const r = await runStep(db, client, 1, "2026-05-31");
  if (!r.ok) throw new Error("setup failed");

  const added = absorbStep(db, r.step.id);
  expect(added?.category).toBe("animals");
  expect(added?.learned_from_item_id).toBe(1);
});

it("absorb leaves lineage null when the step has no anchor (anchor_item_id 0)", async () => {
  const json = JSON.stringify({
    type: "branch",
    anchor_item_id: 0,
    result_text: "犬",
    result_reading: "inu",
    result_translation: "dog",
    new_word: "鳥",
    new_word_reading: "tori",
    new_word_meaning: "bird",
    explanation: "A bird.",
    category: "animals",
  });
  const client: AiClient = { generate: async () => json };
  const r = await runStep(db, client, 1, "2026-05-31");
  if (!r.ok) throw new Error("setup failed");

  const added = absorbStep(db, r.step.id);
  expect(added?.learned_from_item_id).toBeNull();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/service.test.ts -t "lineage"`
Expected: FAIL — `added.category` is `general` / `learned_from_item_id` is `null` for the first test.

- [ ] **Step 3: Implement the service change**

In `lib/service.ts`, update the `createKnown` call inside `absorbStep`:

```ts
const item = createKnown(db, {
  language_id: step.language_id,
  term: step.new_word,
  reading: step.new_word_reading,
  meaning: step.new_word_meaning,
  source: "expansion",
  category: step.category,
  learned_from_item_id: step.anchor_item_id > 0 ? step.anchor_item_id : null,
});
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/service.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/service.ts tests/service.test.ts
git commit -m "feat(service): absorb writes category and lineage onto the new word"
```

---

## Task 7: Universe metrics (`coverageFor`, `computeMetrics`)

**Files:**

- Create: `lib/universe.ts`
- Test: `tests/universe.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `tests/universe.test.ts`:

```ts
import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initSchema, seedLanguages, migrate } from "../lib/db";
import { createKnown } from "../lib/repo/known";
import { coverageFor, computeMetrics } from "../lib/universe";

let db: Database.Database;

beforeEach(() => {
  db = new Database(":memory:");
  initSchema(db);
  migrate(db);
  seedLanguages(db);
});

describe("coverageFor", () => {
  it("reports the first milestone the learner has not yet reached", () => {
    expect(coverageFor(0)).toEqual({ label: "N5", target: 800, percent: 0 });
    expect(coverageFor(400)).toEqual({ label: "N5", target: 800, percent: 50 });
  });

  it("advances to the next milestone once one is met", () => {
    const c = coverageFor(800);
    expect(c.label).toBe("N4");
    expect(c.target).toBe(1500);
  });

  it("caps percent at 100 past the final milestone", () => {
    const c = coverageFor(99999);
    expect(c.label).toBe("N1");
    expect(c.percent).toBe(100);
  });
});

describe("computeMetrics", () => {
  it("counts words and words added in the last 7 days relative to now", () => {
    // old word (created 30 days ago), new word (today)
    db.prepare(
      "INSERT INTO known_items (language_id, term, reading, meaning, source, category, created_at) VALUES (1,'古','furu','old','manual','time','2026-05-01 10:00:00')",
    ).run();
    createKnown(db, {
      language_id: 1,
      term: "新",
      reading: "shin",
      meaning: "new",
      source: "manual",
      category: "time",
    });

    const m = computeMetrics(db, 1, "2026-05-31");
    expect(m.wordsKnown).toBe(2);
    expect(m.addedThisWeek).toBe(1); // only the one created "today"
    expect(m.phrases).toBe(0);
    expect(m.coverage.label).toBe("N5");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/universe.test.ts`
Expected: FAIL — cannot import from `../lib/universe` (file does not exist).

- [ ] **Step 3: Implement `lib/universe.ts` (metrics portion)**

Create `lib/universe.ts`:

```ts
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/universe.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/universe.ts tests/universe.test.ts
git commit -m "feat(universe): coverage milestones and core metrics"
```

---

## Task 8: Assemble the universe (`buildUniverse`)

**Files:**

- Modify: `lib/universe.ts`
- Test: `tests/universe.test.ts`

- [ ] **Step 1: Write the failing test**

Add to `tests/universe.test.ts`, and add `buildUniverse` to the import line:

```ts
import { coverageFor, computeMetrics, buildUniverse } from "../lib/universe";
```

```ts
describe("buildUniverse", () => {
  it("returns all known items as nodes and lineage as edges", () => {
    const parent = createKnown(db, {
      language_id: 1,
      term: "猫",
      reading: "neko",
      meaning: "cat",
      source: "manual",
      category: "animals",
    });
    const child = createKnown(db, {
      language_id: 1,
      term: "好き",
      reading: "suki",
      meaning: "to like",
      source: "expansion",
      category: "feelings",
      learned_from_item_id: parent.id,
    });

    const u = buildUniverse(db, 1, "2026-05-31");
    expect(u.nodes.map((n) => n.id).sort()).toEqual(
      [parent.id, child.id].sort(),
    );
    expect(u.edges).toEqual([{ source: child.id, target: parent.id }]);
    expect(u.metrics.wordsKnown).toBe(2);
  });

  it("produces no edges when nothing has a lineage parent", () => {
    createKnown(db, {
      language_id: 1,
      term: "水",
      reading: "mizu",
      meaning: "water",
      source: "manual",
    });
    const u = buildUniverse(db, 1, "2026-05-31");
    expect(u.edges).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/universe.test.ts -t "buildUniverse"`
Expected: FAIL — `buildUniverse` is not exported.

- [ ] **Step 3: Implement `buildUniverse`**

Append to `lib/universe.ts`:

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/universe.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/universe.ts tests/universe.test.ts
git commit -m "feat(universe): assemble nodes, lineage edges, and metrics"
```

---

## Task 9: Backfill lineage edges for existing data (deterministic)

**Files:**

- Modify: `lib/universe.ts`
- Test: `tests/universe.test.ts`

- [ ] **Step 1: Write the failing test**

Add to `tests/universe.test.ts`, and add `backfillEdges` to the import line:

```ts
import {
  coverageFor,
  computeMetrics,
  buildUniverse,
  backfillEdges,
} from "../lib/universe";
```

```ts
describe("backfillEdges", () => {
  it("links pre-existing expansion words to their step anchor", () => {
    const anchor = createKnown(db, {
      language_id: 1,
      term: "猫",
      reading: "neko",
      meaning: "cat",
      source: "manual",
      category: "animals",
    });
    // a word that was absorbed before lineage tracking existed (no parent set)
    const orphan = createKnown(db, {
      language_id: 1,
      term: "好き",
      reading: "suki",
      meaning: "to like",
      source: "expansion",
      category: "feelings",
    });
    // an absorbed step recording how 好き grew from 猫
    db.prepare(
      `INSERT INTO steps
         (language_id, step_date, type, anchor_item_id, result_text, result_reading,
          result_translation, new_word, new_word_reading, new_word_meaning, explanation, category, absorbed)
       VALUES (1,'2026-05-20','branch',?, '猫が好き','neko ga suki','I like cats','好き','suki','to like','x','feelings',1)`,
    ).run(anchor.id);

    const updated = backfillEdges(db, 1);
    expect(updated).toBe(1);

    const reloaded = db
      .prepare("SELECT learned_from_item_id FROM known_items WHERE id = ?")
      .get(orphan.id) as { learned_from_item_id: number };
    expect(reloaded.learned_from_item_id).toBe(anchor.id);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/universe.test.ts -t "backfillEdges"`
Expected: FAIL — `backfillEdges` is not exported.

- [ ] **Step 3: Implement `backfillEdges`**

Append to `lib/universe.ts`:

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/universe.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/universe.ts tests/universe.test.ts
git commit -m "feat(universe): deterministic backfill of lineage edges"
```

---

## Task 10: `GET /api/universe` route

**Files:**

- Create: `app/api/universe/route.ts`

- [ ] **Step 1: Implement the route**

Create `app/api/universe/route.ts` (thin adapter, mirrors `app/api/known/route.ts` style):

```ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { buildUniverse } from "@/lib/universe";

const LANGUAGE_ID = 1;

export async function GET() {
  const now = new Date().toISOString().slice(0, 10);
  const universe = buildUniverse(getDb(), LANGUAGE_ID, now);
  return NextResponse.json(universe);
}
```

- [ ] **Step 2: Verify it type-checks and the dev server serves it**

Run: `npx tsc --noEmit`
Expected: PASS (no errors).

Then manually: `npm run dev`, and in another terminal:
Run: `curl -s localhost:3000/api/universe | head -c 400`
Expected: JSON containing `"nodes"`, `"edges"`, and `"metrics"` (the 5 seeded words appear as nodes; `metrics.wordsKnown` is 5).

- [ ] **Step 3: Commit**

```bash
git add app/api/universe/route.ts
git commit -m "feat(api): GET /api/universe returns nodes, edges, and metrics"
```

---

## Task 11: `POST /api/known` accepts an optional category

**Files:**

- Modify: `app/api/known/route.ts`

- [ ] **Step 1: Implement the change**

In `app/api/known/route.ts`, read `category` from the body and pass it through (defaulting to `general`):

```ts
const { term, reading, meaning, category } = body ?? {};
if (!term || !reading || !meaning) {
  return NextResponse.json(
    { error: "term, reading, and meaning are required." },
    { status: 400 },
  );
}
const item = createKnown(getDb(), {
  language_id: LANGUAGE_ID,
  term,
  reading,
  meaning,
  source: "manual",
  category: category || "general",
});
return NextResponse.json({ item }, { status: 201 });
```

- [ ] **Step 2: Verify type-check**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add app/api/known/route.ts
git commit -m "feat(api): manual word add accepts an optional category"
```

---

## Task 12: Full verification

**Files:** none (verification only)

- [ ] **Step 1: Run the entire test suite**

Run: `npm test`
Expected: PASS — all suites green, including the new `tests/universe.test.ts` and the additions to db/known/steps/ai/service tests.

- [ ] **Step 2: Type-check the whole project**

Run: `npx tsc --noEmit`
Expected: PASS — no errors.

- [ ] **Step 3: Smoke-test the existing app end to end**

Run: `npm run dev`, then exercise the existing Today flow (generate a step, absorb it) and confirm `curl -s localhost:3000/api/universe` now shows the absorbed word as a node with a non-null `learned_from_item_id` in `edges`, and `metrics.wordsKnown` incremented.
Expected: behaviour unchanged for the user; universe payload reflects the new word and its lineage edge.

---

## Self-Review Notes (for the implementer)

- **Spec coverage:** §5 (columns + backfill) → Tasks 2, 3, 9; §6 (nodes/edges/clusters via `category`) → Tasks 3, 8 (clustering itself is a frontend concern, Plan 2); §7 (`/api/universe`, augmented step/absorb/known) → Tasks 4, 6, 10, 11 (step response carries `category` automatically via the `Step` type); §8 (metrics) → Tasks 7, 8.
- **Carried but not yet surfaced:** AI-driven _re-categorization_ of pre-existing words (vs. the `general` default) is intentionally deferred — migration defaults old rows to `general`, new words get real categories immediately, and `backfillEdges` restores their connections deterministically without AI. Add a categorization backfill later only if the all-`general` starting cluster proves unsatisfying (YAGNI).
- **Type consistency:** `category: string` and `learned_from_item_id: number | null` are used identically across `types.ts`, both repos, `service.ts`, and `universe.ts`. `CoreMetrics`, `UniverseEdge`, and `Universe` are defined once in `lib/universe.ts` and consumed by the route.
