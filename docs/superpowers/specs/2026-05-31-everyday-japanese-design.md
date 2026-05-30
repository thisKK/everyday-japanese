# Everyday Japanese — Expansion-Engine MVP Design

**Date:** 2026-05-31
**Status:** Approved design (pending final spec review)

## 1. Overview

A single-user web app that helps you grow a target language one small step at a
time. You keep a list of words and phrases you already know. Each time you press
**"Next step"**, the AI builds slightly more natural language by adding **exactly
one simple new word** — either extending your current growing phrase or reusing a
word you already know in a fresh short sentence. You then **absorb** that new word
into your known list. Reinforcement is implicit: every step reuses words you
already have.

The first target language is **Japanese**, but the architecture is
language-agnostic so future languages (e.g. Chinese) can be added without schema
changes.

### Core mechanic (worked example)

- You know: こんにちは _(konnichiwa — hello)_
- **Extend** → こんにちは、みんな _(hello, everyone)_ — adds みんな _(everyone)_
- **Extend** → こんにちは、みんな、元気？ _(hello everyone, how are you?)_ — adds 元気 _(well)_
- **Branch** → reuse みんな → みんな、いる？ _(is everyone here?)_ — introduces いる _(to be/exist)_

Each step adds one simple, common word and explains why the result is more
natural.

## 2. Goals & Non-Goals

**Goals**

- Frictionless daily growth: one button, one small new word per step.
- Always build on what the user already knows (reinforcement by reuse).
- Keep new words simple and common; keep phrases short and natural.
- Be ready for additional languages without rework.

**Non-Goals (fast-follows, explicitly out of MVP)**

- Web Push reminders / scheduled notifications.
- Authentication / multi-user.
- Formal spaced-repetition (SM-2) grading.
- Audio / text-to-speech.
- Progress stats / analytics.
- Mobile / native apps.

## 3. Tech Stack

- **Next.js (App Router)** — one full-stack codebase, server routes for API + AI.
- **SQLite** — local file database, zero-ops for single user.
- **Anthropic Claude API** — on-demand generation of each expansion step.
- TypeScript throughout.

## 4. Data Model (SQLite)

### `languages`

| column | type        | notes           |
| ------ | ----------- | --------------- |
| id     | INTEGER PK  |                 |
| code   | TEXT UNIQUE | e.g. `ja`       |
| name   | TEXT        | e.g. `Japanese` |

Seeded with Japanese (`ja`).

### `known_items`

Words/phrases the user knows.
| column | type | notes |
| --- | --- | --- |
| id | INTEGER PK | |
| language_id | INTEGER FK → languages.id | |
| term | TEXT | e.g. こんにちは |
| reading | TEXT | rōmaji/kana, e.g. konnichiwa |
| meaning | TEXT | e.g. hello |
| source | TEXT | `manual` or `expansion` |
| created_at | TEXT (ISO) | |

Seeded with: こんにちは (hello), みんな (everyone), 元気 (well/fine),
ありがとう (thank you), はい (yes).

### `steps`

Each generated expansion step.
| column | type | notes |
| --- | --- | --- |
| id | INTEGER PK | |
| language_id | INTEGER FK → languages.id | |
| step_date | TEXT (date) | the day it was generated |
| type | TEXT | `extend` or `branch` |
| anchor_item_id | INTEGER FK → known_items.id | the known item built upon |
| result_text | TEXT | the new phrase, e.g. こんにちは、みんな |
| result_reading | TEXT | reading of the result |
| result_translation | TEXT | English translation of the result |
| new_word | TEXT | the single new word introduced |
| new_word_reading | TEXT | reading of the new word |
| new_word_meaning | TEXT | meaning of the new word |
| explanation | TEXT | short "why this is more natural" note |
| absorbed | INTEGER (0/1) | whether the new word was added to known_items |
| created_at | TEXT (ISO) | |

**Current chain** = the most recent `extend` step results in order. No extra
table needed. Absorbing a step inserts a `known_items` row with
`source='expansion'` and sets `steps.absorbed = 1`.

## 5. Components

### Pages (App Router)

- `/` — **Today**: shows known words and the **"Next step"** button; renders the
  latest generated step (result phrase, reading, translation, new word,
  explanation) with an **Absorb** action.
- `/words` — manage known items (list, add, edit, delete).

### API routes

- `/api/known` — CRUD for `known_items`.
- `/api/step` — generates the next expansion step (on demand) and persists it;
  returns the step.
- `/api/absorb` — promotes a step's `new_word` into `known_items`
  (`source='expansion'`) and marks the step `absorbed`.

### Library modules

- `lib/ai.ts` — builds the prompt from known items + recent steps, calls Claude,
  validates the JSON response, and falls back gracefully on failure.
- `lib/lang/ja.ts` — implements a `LanguagePack` interface (reading label =
  rōmaji/kana, prompt hints for Japanese). Adding Chinese later = a new
  `languages` row + `lib/lang/zh.ts` (pinyin), no schema change.
- `lib/db.ts` — SQLite connection + schema setup + seed.

## 6. AI Step Contract

`lib/ai.ts` sends Claude the user's known words and the recent chain, and requires
a **strict JSON** response:

```json
{
  "type": "extend | branch",
  "anchor_item_id": 0,
  "result_text": "こんにちは、みんな",
  "result_reading": "konnichiwa, minna",
  "result_translation": "hello, everyone",
  "new_word": "みんな",
  "new_word_reading": "minna",
  "new_word_meaning": "everyone",
  "explanation": "Adding みんな naturally greets a group."
}
```

**Prompt rules:**

- Add **exactly one** new word, and it must be common/simple.
- Keep the result short and natural.
- Mostly **extend** the latest phrase; occasionally **branch** by reusing a known
  word in a new short sentence.
- Use only words the user already knows plus the single new word.

**Validation & fallback:** `lib/ai.ts` validates the JSON shape and required
fields. On a failed call or malformed response, `/api/step` returns a clear error
and the Today page still renders the known-words list — the app never crashes and
the user's data is never affected.

## 7. Multi-Language Readiness

All language-specific behaviour lives behind the `LanguagePack` interface and the
`language_id` foreign key. Adding a language requires only:

1. A new `languages` row.
2. A new `lib/lang/<code>.ts` implementing `LanguagePack`.

No schema migrations.

## 8. Testing

- **Unit:** AI-response validator and fallback behaviour in `lib/ai.ts`.
- **Unit:** language pack reading/label behaviour for `ja`.
- **Integration smoke:** `/api/step` happy path with a **mocked** Claude client.
- **Integration:** `/api/known` CRUD and `/api/absorb` promotion (new word appears
  in `known_items`, step marked absorbed).

## 9. Open Decisions Resolved

- **Review model:** pure expansion engine, no formal SRS for MVP.
- **Step cadence:** "Next step" generates on demand (several in a row allowed);
  each step recorded by date. Daily rhythm returns with push reminders later.
- **Cold start:** pre-seed five beginner Japanese words.
- **Reminders:** Web Push deferred to the first fast-follow; designed to drop in
  cleanly (steps + known items are the source of truth).
