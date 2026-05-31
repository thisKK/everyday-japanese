# Expansion Variety, Vocabulary Teaching, and Dedup — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the expansion engine favor varied, fresh sentences, teach the new vocabulary word in each step, and stop the known-words list from accumulating duplicates.

**Architecture:** Three independent slices: (1) prompt rules in `lib/ai.ts` (variety + no-repeat + teach-the-word), (2) a `migrate()` step in `lib/db.ts` that dedupes existing `known_items` and adds a unique index, and (3) a conflict-safe `createKnown` in `lib/repo/known.ts` so `absorbStep` never re-adds a known word. Each is TDD'd with the existing Vitest + in-memory SQLite setup.

**Tech Stack:** Next.js 15, TypeScript, better-sqlite3, Vitest. Tests live under `tests/` and run with `npx vitest run`.

**Spec:** `docs/superpowers/specs/2026-05-31-expansion-variety-and-dedup-design.md`

---

## File Structure

- `lib/ai.ts` — `buildPrompt` rules block (variety, no-repeat, explanation guidance). No schema/signature change.
- `lib/db.ts` — new exported `migrate(db)`; called inside `createDb` between `initSchema` and `seedLanguages`.
- `lib/repo/known.ts` — `createKnown` becomes conflict-safe (returns existing row on duplicate `(language_id, term)`).
- `tests/ai-prompt.test.ts` — assert the three new prompt rules.
- `tests/db.test.ts` — assert dedup migration + unique index.
- `tests/repo/known.test.ts` — assert `createKnown` dedup.
- `tests/service.test.ts` — decouple the existing sample from a seeded word; add an `absorbStep` dedup test.

No FK breakage: the migration keeps the lowest `id` per `(language_id, term)`, so any `steps.anchor_item_id` references to the earliest row stay valid.

---

## Task 1: Prompt — favor variety, forbid repeats, teach the new word

**Files:**

- Modify: `lib/ai.ts` (the `Rules:` block inside `buildPrompt`)
- Test: `tests/ai-prompt.test.ts`

- [ ] **Step 1: Add failing prompt-content tests**

Append these `it` blocks inside the `describe("buildPrompt", ...)` block in `tests/ai-prompt.test.ts` (after the existing "mentions the reading label" test, before the closing `});`):

```typescript
it("favors branching to a fresh everyday theme", () => {
  const p = buildPrompt(known, steps, ja);
  expect(p.toLowerCase()).toContain("branch");
  expect(p).toMatch(/theme/i);
});

it("forbids reusing an already-known word as the new word", () => {
  const p = buildPrompt(known, steps, ja);
  expect(p).toMatch(/must not already/i);
  expect(p).toMatch(/genuinely new/i);
});

it("asks the explanation to teach the new word", () => {
  const p = buildPrompt(known, steps, ja);
  expect(p).toMatch(/explanation/i);
  expect(p).toMatch(/when and how to use/i);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run tests/ai-prompt.test.ts`
Expected: the three new tests FAIL (current prompt says "Mostly choose 'extend'", has no "must not already" / "genuinely new" / "when and how to use" text).

- [ ] **Step 3: Replace the Rules block in `buildPrompt`**

In `lib/ai.ts`, replace this exact current block:

```typescript
Rules:
- Add EXACTLY ONE new word. It must be common, simple, and beginner-friendly.
- Keep the result short and natural — no long or advanced sentences.
- Use only words the learner already knows plus the one new word.
- Mostly choose "extend"; occasionally choose "branch" to reuse a known word freshly.
- "anchor_item_id" must be the id of the known item you built upon (use the closest match; 0 if none).
- The reading uses ${pack.readingLabel}.
- Fill in EVERY field with a non-empty value. Always provide the ${pack.readingLabel} reading for both "result_reading" and "new_word_reading" — never leave a reading blank.
```

with:

```typescript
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
- Fill in EVERY field with a non-empty value. Always provide the ${pack.readingLabel} reading for both "result_reading" and "new_word_reading" — never leave a reading blank.
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run tests/ai-prompt.test.ts`
Expected: PASS (all 5 tests in the file).

- [ ] **Step 5: Commit**

```bash
git add lib/ai.ts tests/ai-prompt.test.ts
git commit -m "feat(ai): favor varied sentences, forbid repeats, teach the new word"
```

---

## Task 2: DB migration — dedupe known_items + unique index

**Files:**

- Modify: `lib/db.ts` (add `migrate`, wire into `createDb`)
- Test: `tests/db.test.ts`

- [ ] **Step 1: Add failing migration tests**

Add `migrate` to the import at the top of `tests/db.test.ts`:

```typescript
import { createDb, migrate } from "../lib/db";
```

Append these `it` blocks inside the `describe("createDb", ...)` block (before its closing `});`):

```typescript
it("dedupes duplicate known_items down to the earliest row", () => {
  const db = createDb(":memory:");
  // Simulate a pre-migration DB that accumulated a duplicate.
  db.exec("DROP INDEX IF EXISTS idx_known_items_lang_term");
  db.prepare(
    "INSERT INTO known_items (language_id, term, reading, meaning, source) VALUES (1, 'こんにちは', 'konnichiwa', 'hello', 'expansion')",
  ).run();
  const before = db
    .prepare("SELECT COUNT(*) AS c FROM known_items WHERE term = 'こんにちは'")
    .get() as { c: number };
  expect(before.c).toBe(2);

  migrate(db);

  const rows = db
    .prepare("SELECT id FROM known_items WHERE term = 'こんにちは' ORDER BY id")
    .all() as { id: number }[];
  expect(rows.length).toBe(1);
  expect(rows[0].id).toBe(1); // earliest (seeded) row kept
});

it("creates a unique index that blocks duplicate known_items", () => {
  const db = createDb(":memory:");
  expect(() =>
    db
      .prepare(
        "INSERT INTO known_items (language_id, term, reading, meaning, source) VALUES (1, 'こんにちは', 'x', 'y', 'expansion')",
      )
      .run(),
  ).toThrow();
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run tests/db.test.ts`
Expected: FAIL — `migrate` is not exported (import error), and there is no unique index yet.

- [ ] **Step 3: Add `migrate` and wire it into `createDb`**

In `lib/db.ts`, add this function immediately after `initSchema`:

```typescript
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
}
```

Then update `createDb` to call it. Replace this exact block:

```typescript
initSchema(db);
seedLanguages(db);
seedKnown(db);
return db;
```

with:

```typescript
initSchema(db);
migrate(db);
seedLanguages(db);
seedKnown(db);
return db;
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run tests/db.test.ts`
Expected: PASS (all 5 tests). The pre-existing "seeds five starter words" test still passes because `seedKnown` inserts 5 distinct terms.

- [ ] **Step 5: Commit**

```bash
git add lib/db.ts tests/db.test.ts
git commit -m "feat(db): dedupe known_items and enforce unique (language_id, term)"
```

---

## Task 3: Decouple the service test from a seeded word

The existing `tests/service.test.ts` sample uses `new_word: "みんな"`, which is a seeded starter word. Once `createKnown` dedupes (Task 4), absorbing `みんな` will return the existing seeded row and NOT increase the count — breaking the existing `before + 1` assertion. Change the sample to a genuinely new word first, so the test stays meaningful and every commit stays green.

**Files:**

- Modify: `tests/service.test.ts`

- [ ] **Step 1: Change the sample to a non-seeded word**

In `tests/service.test.ts`, replace this exact block:

```typescript
const sample: StepResult = {
  type: "extend",
  anchor_item_id: 1,
  result_text: "こんにちは、みんな",
  result_reading: "konnichiwa, minna",
  result_translation: "hello, everyone",
  new_word: "みんな",
  new_word_reading: "minna",
  new_word_meaning: "everyone",
  explanation: "Adds 'everyone'.",
};
```

with:

```typescript
const sample: StepResult = {
  type: "branch",
  anchor_item_id: 1,
  result_text: "こんにちは、ねこ",
  result_reading: "konnichiwa, neko",
  result_translation: "hello, cat",
  new_word: "ねこ",
  new_word_reading: "neko",
  new_word_meaning: "cat",
  explanation:
    "ねこ (neko) means 'cat'. Use it for a pet or any cat, e.g. ねこ、かわいい (the cat is cute).",
};
```

Then update the two assertions that reference `みんな`:

Replace `if (result.ok) expect(result.step.new_word).toBe("みんな");` with:

```typescript
if (result.ok) expect(result.step.new_word).toBe("ねこ");
```

Replace `expect(item?.term).toBe("みんな");` with:

```typescript
expect(item?.term).toBe("ねこ");
```

- [ ] **Step 2: Run the tests to verify they pass**

Run: `npx vitest run tests/service.test.ts`
Expected: PASS — `ねこ` is not seeded, so `absorbStep` adds it and `listKnown` grows by 1, satisfying `before + 1`.

- [ ] **Step 3: Commit**

```bash
git add tests/service.test.ts
git commit -m "test(service): use a non-seeded word in the absorb sample"
```

---

## Task 4: Conflict-safe `createKnown` + absorb dedup

**Files:**

- Modify: `lib/repo/known.ts` (`createKnown`)
- Test: `tests/repo/known.test.ts`, `tests/service.test.ts`

- [ ] **Step 1: Add a failing repo dedup test**

Append this `it` block inside the `describe("known repo", ...)` block in `tests/repo/known.test.ts` (before its closing `});`):

```typescript
it("returns the existing item instead of duplicating a known term", () => {
  const all = listKnown(db, LANG);
  const first = all[0]; // seeded こんにちは
  const again = createKnown(db, {
    language_id: LANG,
    term: first.term,
    reading: first.reading,
    meaning: first.meaning,
    source: "expansion",
  });
  expect(again.id).toBe(first.id);
  expect(listKnown(db, LANG).length).toBe(all.length);
});
```

- [ ] **Step 2: Add a failing service absorb-dedup test**

Append this `it` block inside the `describe("service", ...)` block in `tests/service.test.ts` (before its closing `});`):

```typescript
it("absorbStep does not duplicate a word already known", async () => {
  const db = createDb(":memory:");
  const dupSample: StepResult = {
    ...sample,
    new_word: "こんにちは",
    new_word_reading: "konnichiwa",
    new_word_meaning: "hello",
  };
  const client = new FakeAi(jsonOf(dupSample));
  const run = await runStep(db, client, 1, "2026-01-01");
  expect(run.ok).toBe(true);
  if (!run.ok) return;
  const before = listKnown(db, 1).length;
  const item = absorbStep(db, run.step.id);
  expect(item?.term).toBe("こんにちは");
  expect(listKnown(db, 1).length).toBe(before); // no new row added
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npx vitest run tests/repo/known.test.ts tests/service.test.ts`
Expected: the two new tests FAIL — current `createKnown` always inserts, so the duplicate `こんにちは` insert throws on the unique index (added in Task 2), surfacing as an error in both new tests.

- [ ] **Step 4: Make `createKnown` conflict-safe**

In `lib/repo/known.ts`, replace this exact current function:

```typescript
export function createKnown(db: DB, input: CreateKnownInput): KnownItem {
  const info = db
    .prepare(
      "INSERT INTO known_items (language_id, term, reading, meaning, source) VALUES (?, ?, ?, ?, ?)",
    )
    .run(
      input.language_id,
      input.term,
      input.reading,
      input.meaning,
      input.source,
    );
  return getKnown(db, Number(info.lastInsertRowid)) as KnownItem;
}
```

with:

```typescript
export function createKnown(db: DB, input: CreateKnownInput): KnownItem {
  // The known list is deduped on (language_id, term): if the term already
  // exists for this language, return the existing row instead of inserting.
  const existing = db
    .prepare("SELECT * FROM known_items WHERE language_id = ? AND term = ?")
    .get(input.language_id, input.term) as KnownItem | undefined;
  if (existing) return existing;
  const info = db
    .prepare(
      "INSERT INTO known_items (language_id, term, reading, meaning, source) VALUES (?, ?, ?, ?, ?)",
    )
    .run(
      input.language_id,
      input.term,
      input.reading,
      input.meaning,
      input.source,
    );
  return getKnown(db, Number(info.lastInsertRowid)) as KnownItem;
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run tests/repo/known.test.ts tests/service.test.ts`
Expected: PASS (both files green, including the two new tests).

- [ ] **Step 6: Commit**

```bash
git add lib/repo/known.ts tests/repo/known.test.ts tests/service.test.ts
git commit -m "feat(known): dedupe on absorb, returning the existing item"
```

---

## Final verification

- [ ] **Run the full suite and typecheck**

Run: `npx vitest run && npx tsc --noEmit`
Expected: all test files pass; `tsc` reports no errors.

- [ ] **Confirm the spec is fully covered** (variety prompt, teach-the-word prompt, no-repeat prompt rule, unique index, dedup migration of existing data, conflict-safe `createKnown`). All map to Tasks 1, 2, and 4. Junk particle/compound entries are intentionally left for manual pruning via the Words page (spec "Out of scope").
