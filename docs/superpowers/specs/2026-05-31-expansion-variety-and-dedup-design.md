# Expansion engine: variety, vocabulary teaching, and dedup

**Date:** 2026-05-31
**Status:** Approved (pending spec review)
**Branch:** `feat/expansion-engine-mvp`

## Problem

Real usage of the expansion engine surfaced three problems:

1. **Steps stay glued to one sentence.** The model keeps growing a single
   dialogue instead of exploring varied everyday contexts, so every known word
   ends up clustered around the same phrase.
2. **Steps don't teach the vocabulary.** The `explanation` narrates how the
   sentence fits together rather than teaching the new word itself.
3. **The known list fills with duplicates.** Words already known
   (`ありがとう`, `またね`, `ございます`, `こんにちは`) appear two or more times
   because nothing prevents re-adding them.

## Root causes (verified in code)

- `lib/ai.ts` `buildPrompt` rule says _"Mostly choose extend"_ and feeds the
  whole recent chain — biasing the model toward lengthening one sentence.
- `buildPrompt`'s JSON shape includes an `explanation` field but gives **no
  guidance** on its content.
- `lib/repo/known.ts` `createKnown` does a plain `INSERT`; there is **no
  `UNIQUE` constraint** on `known_items(language_id, term)`. `absorbStep`
  therefore inserts a duplicate whenever the model re-picks a known word.
- The chain ordering is **not** a bug: `recentSteps` reverses rows to
  oldest→newest, matching the prompt's "last line is the current phrase."

## Design

### 1. Favor variety — `buildPrompt` (`lib/ai.ts`)

- Replace the _"Mostly choose extend"_ rule with a branch-favoring rule:
  prefer `branch` — reuse a known word in a **new short everyday sentence on a
  different theme** (food, family, weather, time, shopping, feelings, etc.).
  Use `extend` only occasionally, and keep the growing phrase short (cap ~8
  words) so it never sprawls.
- Add the recent `result_text`s to the prompt explicitly framed as
  _"avoid repeating these — choose a fresh angle."_ (They are already passed in
  as the chain; this reframes their purpose.)

### 2. Teach the new word — `buildPrompt` (`lib/ai.ts`)

- Add explicit guidance for the `explanation` field: explain the **new word
  itself** — its meaning, when/how to use it, any nuance, and one tiny extra
  example using it. No JSON schema change; only richer content in the existing
  `explanation` field.

### 3. Prevent + dedup — prompt + data layer

- **Prompt (`lib/ai.ts`):** add a rule — _the new word MUST NOT already appear
  in the known list above; pick a genuinely new word._
- **Schema (`lib/db.ts`):** add a `UNIQUE` index on
  `known_items(language_id, term)`.
- **`createKnown` (`lib/repo/known.ts`):** make it conflict-safe — on a
  duplicate `(language_id, term)`, return the existing row instead of inserting.
  `absorbStep` then never produces a duplicate (and still marks the step
  absorbed).
- **Existing-data migration (`lib/db.ts`):** a one-time `migrate(db)` step run
  during init that **deletes duplicate `known_items` rows (keeping the lowest
  `id` per `(language_id, term)`) BEFORE creating the unique index**, so the
  current polluted DB is repaired. Steps reference `anchor_item_id`, and the
  migration keeps the earliest row to minimize FK churn. Note: a step that was
  anchored to a _deleted_ duplicate (a higher `id`) will be left with a dangling
  `anchor_item_id`. This is tolerated by design — `anchor_item_id` is write-only
  context that is never read back or joined, so a dangling value is inert (and
  `PRAGMA foreign_keys = OFF` means the delete never errors).

### Out of scope (YAGNI)

- Junk compound/particle entries already in the list (`ですか`, `です`,
  `元気ですか`, `、`, `ございます`) are distinct terms; the unique index won't
  touch them, and some are legitimately useful. The user prunes these manually
  via the existing Words page. No auto-deletion.
- No new `example` field on the step schema — the example lives inside
  `explanation`.

## Testing

- **Prompt content** (`tests/ai-prompt.test.ts`): assert the prompt contains
  the branch-favoring rule, the "must not already be known" rule, and the
  new-word `explanation` guidance.
- **Dedup** (`tests/repo/known.test.ts` and/or `tests/service.test.ts`):
  `createKnown`/`absorbStep` with an already-known term returns the existing
  row and adds no new row; the step is still marked absorbed.
- **Migration** (`tests/db.test.ts`): seed a DB containing duplicate
  `known_items`, run `migrate`, assert duplicates collapse to one row (lowest
  `id` kept) and the unique index exists.

## Files touched

- `lib/ai.ts` — prompt rules (variety, teaching, no-repeat)
- `lib/db.ts` — unique index + `migrate` dedup, wired into init
- `lib/repo/known.ts` — conflict-safe `createKnown`
- Tests: `tests/ai-prompt.test.ts`, `tests/repo/known.test.ts`,
  `tests/service.test.ts`, `tests/db.test.ts`
