# Everyday Japanese MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a single-user web app where you keep a list of known Japanese words and press "Next step" to have Claude grow your language one simple new word at a time (extend a phrase or branch a known word), then absorb that word into what you know.

**Architecture:** Next.js (App Router) full-stack app over SQLite. Pure functions in `lib/` (db, repos, language packs, AI prompt/parse, service orchestration) hold all logic and are unit-tested with an in-memory database and a fake AI client. Thin API route adapters expose the service; two client pages (Today, Words) drive the UI. All language-specific behaviour sits behind a `LanguagePack` interface so future languages need no schema change.

**Tech Stack:** TypeScript, Next.js 15 (App Router), React 19, better-sqlite3, @anthropic-ai/sdk, Vitest.

---

## File Structure

| File                          | Responsibility                                                           |
| ----------------------------- | ------------------------------------------------------------------------ |
| `lib/types.ts`                | Shared types: `KnownItem`, `Step`, `StepResult`                          |
| `lib/db.ts`                   | SQLite connection, schema, seed, singleton `getDb()`                     |
| `lib/repo/known.ts`           | CRUD queries for `known_items`                                           |
| `lib/repo/steps.ts`           | Insert / list / mark-absorbed queries for `steps`; `getLanguage`         |
| `lib/lang/types.ts`           | `LanguagePack` interface                                                 |
| `lib/lang/ja.ts`              | Japanese language pack                                                   |
| `lib/lang/index.ts`           | `getLanguagePack(code)` registry                                         |
| `lib/ai.ts`                   | `buildPrompt`, `parseStepResponse`, `generateStep`, `AiClient` interface |
| `lib/anthropic.ts`            | Real `AiClient` backed by the Anthropic SDK                              |
| `lib/service.ts`              | `runStep`, `absorbStep` — compose repos + AI                             |
| `app/api/known/route.ts`      | GET list / POST create                                                   |
| `app/api/known/[id]/route.ts` | PUT update / DELETE                                                      |
| `app/api/step/route.ts`       | POST generate next step                                                  |
| `app/api/absorb/route.ts`     | POST absorb a step's new word                                            |
| `app/layout.tsx`              | Root layout + nav                                                        |
| `app/page.tsx`                | Today page (known words + Next step + Absorb)                            |
| `app/words/page.tsx`          | Manage known words                                                       |
| `tests/**`                    | Vitest unit/integration tests mirroring `lib/`                           |

---

## Task 1: Project scaffolding & tooling

**Files:**

- Create: `package.json`, `tsconfig.json`, `next.config.mjs`, `vitest.config.ts`, `.env.example`, `.gitignore`, `tests/sanity.test.ts`

- [ ] **Step 1: Initialize package and install dependencies**

Run:

```bash
npm init -y
npm install next@15 react@19 react-dom@19 better-sqlite3 @anthropic-ai/sdk
npm install -D typescript @types/react@19 @types/react-dom@19 @types/node @types/better-sqlite3 vitest
```

- [ ] **Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "ES2022"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "preserve",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "incremental": true,
    "baseUrl": ".",
    "paths": { "@/*": ["./*"] },
    "plugins": [{ "name": "next" }]
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx"],
  "exclude": ["node_modules"]
}
```

- [ ] **Step 3: Create `next.config.mjs`**

```js
/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["better-sqlite3"],
};
export default nextConfig;
```

- [ ] **Step 4: Create `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
```

- [ ] **Step 5: Create `.env.example` and `.gitignore`**

`.env.example`:

```
ANTHROPIC_API_KEY=sk-ant-...
DB_PATH=data/app.db
```

`.gitignore`:

```
node_modules/
.next/
data/
.env
*.db
*.db-*
```

- [ ] **Step 6: Add scripts to `package.json`**

Add this `"scripts"` block (replace the generated one):

```json
"scripts": {
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "test": "vitest run"
}
```

- [ ] **Step 7: Write a sanity test**

`tests/sanity.test.ts`:

```ts
import { describe, it, expect } from "vitest";

describe("tooling", () => {
  it("runs vitest", () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 8: Run the sanity test to verify tooling**

Run: `npm test`
Expected: PASS (1 test passed).

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "chore: scaffold Next.js + SQLite + Vitest project"
```

---

## Task 2: Shared types & database schema

**Files:**

- Create: `lib/types.ts`, `lib/db.ts`, `tests/db.test.ts`

- [ ] **Step 1: Create shared types**

`lib/types.ts`:

```ts
export interface KnownItem {
  id: number;
  language_id: number;
  term: string;
  reading: string;
  meaning: string;
  source: "manual" | "expansion";
  created_at: string;
}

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
  absorbed: 0 | 1;
  created_at: string;
}

/** AI output for one expansion step, before persistence. */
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
}
```

- [ ] **Step 2: Write the failing test for schema + seed**

`tests/db.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import Database from "better-sqlite3";
import { initSchema, seedLanguages, seedKnown } from "../lib/db";

function freshDb() {
  const db = new Database(":memory:");
  initSchema(db);
  seedLanguages(db);
  return db;
}

describe("db schema & seed", () => {
  it("creates tables and seeds Japanese as language id 1", () => {
    const db = freshDb();
    const lang = db
      .prepare("SELECT * FROM languages WHERE code = 'ja'")
      .get() as any;
    expect(lang.id).toBe(1);
    expect(lang.name).toBe("Japanese");
  });

  it("seeds five beginner known words for Japanese", () => {
    const db = freshDb();
    seedKnown(db);
    const rows = db
      .prepare("SELECT * FROM known_items WHERE language_id = 1")
      .all();
    expect(rows.length).toBe(5);
    const terms = rows.map((r: any) => r.term);
    expect(terms).toContain("こんにちは");
  });

  it("seedKnown is idempotent", () => {
    const db = freshDb();
    seedKnown(db);
    seedKnown(db);
    const count = db
      .prepare("SELECT COUNT(*) AS c FROM known_items")
      .get() as any;
    expect(count.c).toBe(5);
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `npm test -- tests/db.test.ts`
Expected: FAIL — `initSchema`/`seedLanguages` not exported.

- [ ] **Step 4: Implement `lib/db.ts`**

```ts
import Database from "better-sqlite3";
import { existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export type DB = Database.Database;

export function initSchema(db: DB): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS languages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS known_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      language_id INTEGER NOT NULL REFERENCES languages(id),
      term TEXT NOT NULL,
      reading TEXT NOT NULL,
      meaning TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'manual',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS steps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      language_id INTEGER NOT NULL REFERENCES languages(id),
      step_date TEXT NOT NULL,
      type TEXT NOT NULL,
      anchor_item_id INTEGER NOT NULL,
      result_text TEXT NOT NULL,
      result_reading TEXT NOT NULL,
      result_translation TEXT NOT NULL,
      new_word TEXT NOT NULL,
      new_word_reading TEXT NOT NULL,
      new_word_meaning TEXT NOT NULL,
      explanation TEXT NOT NULL,
      absorbed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

export function seedLanguages(db: DB): void {
  db.prepare(
    "INSERT OR IGNORE INTO languages (code, name) VALUES ('ja', 'Japanese')",
  ).run();
}

const JA_SEED = [
  { term: "こんにちは", reading: "konnichiwa", meaning: "hello" },
  { term: "みんな", reading: "minna", meaning: "everyone" },
  { term: "元気", reading: "genki", meaning: "well, fine" },
  { term: "ありがとう", reading: "arigatou", meaning: "thank you" },
  { term: "はい", reading: "hai", meaning: "yes" },
];

export function seedKnown(db: DB): void {
  const lang = db
    .prepare("SELECT id FROM languages WHERE code = 'ja'")
    .get() as { id: number } | undefined;
  if (!lang) return;
  const count = db
    .prepare("SELECT COUNT(*) AS c FROM known_items WHERE language_id = ?")
    .get(lang.id) as { c: number };
  if (count.c > 0) return;
  const insert = db.prepare(
    "INSERT INTO known_items (language_id, term, reading, meaning, source) VALUES (?, ?, ?, ?, 'manual')",
  );
  const tx = db.transaction(() => {
    for (const s of JA_SEED) insert.run(lang.id, s.term, s.reading, s.meaning);
  });
  tx();
}

export function createDb(path: string): DB {
  if (path !== ":memory:") {
    const dir = dirname(path);
    if (dir && !existsSync(dir)) mkdirSync(dir, { recursive: true });
  }
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  initSchema(db);
  seedLanguages(db);
  seedKnown(db);
  return db;
}

let _db: DB | null = null;

export function getDb(): DB {
  if (!_db) _db = createDb(process.env.DB_PATH ?? "data/app.db");
  return _db;
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npm test -- tests/db.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 6: Commit**

```bash
git add lib/types.ts lib/db.ts tests/db.test.ts
git commit -m "feat: add types and SQLite schema with Japanese seed"
```

---

## Task 3: Known-items repository

**Files:**

- Create: `lib/repo/known.ts`, `tests/repo/known.test.ts`

- [ ] **Step 1: Write the failing test**

`tests/repo/known.test.ts`:

```ts
import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initSchema, seedLanguages } from "../../lib/db";
import {
  listKnown,
  createKnown,
  updateKnown,
  deleteKnown,
} from "../../lib/repo/known";

let db: Database.Database;

beforeEach(() => {
  db = new Database(":memory:");
  initSchema(db);
  seedLanguages(db);
});

describe("known repo", () => {
  it("creates and lists items for a language", () => {
    createKnown(db, {
      language_id: 1,
      term: "猫",
      reading: "neko",
      meaning: "cat",
      source: "manual",
    });
    const items = listKnown(db, 1);
    expect(items.length).toBe(1);
    expect(items[0].term).toBe("猫");
    expect(items[0].source).toBe("manual");
  });

  it("updates an item", () => {
    const created = createKnown(db, {
      language_id: 1,
      term: "犬",
      reading: "inu",
      meaning: "dog",
      source: "manual",
    });
    const updated = updateKnown(db, created.id, {
      term: "犬",
      reading: "inu",
      meaning: "a dog",
    });
    expect(updated?.meaning).toBe("a dog");
  });

  it("returns null when updating a missing item", () => {
    expect(
      updateKnown(db, 999, { term: "x", reading: "x", meaning: "x" }),
    ).toBeNull();
  });

  it("deletes an item", () => {
    const created = createKnown(db, {
      language_id: 1,
      term: "魚",
      reading: "sakana",
      meaning: "fish",
      source: "manual",
    });
    expect(deleteKnown(db, created.id)).toBe(true);
    expect(listKnown(db, 1).length).toBe(0);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- tests/repo/known.test.ts`
Expected: FAIL — module `lib/repo/known` not found.

- [ ] **Step 3: Implement `lib/repo/known.ts`**

```ts
import type { DB } from "../db";
import type { KnownItem } from "../types";

export interface CreateKnownInput {
  language_id: number;
  term: string;
  reading: string;
  meaning: string;
  source: "manual" | "expansion";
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
  const info = db.prepare("DELETE FROM known_items WHERE id = ?").run(id);
  return info.changes > 0;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- tests/repo/known.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/repo/known.ts tests/repo/known.test.ts
git commit -m "feat: add known-items repository"
```

---

## Task 4: Steps repository

**Files:**

- Create: `lib/repo/steps.ts`, `tests/repo/steps.test.ts`

- [ ] **Step 1: Write the failing test**

`tests/repo/steps.test.ts`:

```ts
import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initSchema, seedLanguages } from "../../lib/db";
import {
  insertStep,
  recentSteps,
  getStep,
  markAbsorbed,
  getLanguage,
} from "../../lib/repo/steps";
import type { StepResult } from "../../lib/types";

let db: Database.Database;

const sample: StepResult = {
  type: "extend",
  anchor_item_id: 1,
  result_text: "こんにちは、みんな",
  result_reading: "konnichiwa, minna",
  result_translation: "hello, everyone",
  new_word: "みんな",
  new_word_reading: "minna",
  new_word_meaning: "everyone",
  explanation: "Adding みんな naturally greets a group.",
};

beforeEach(() => {
  db = new Database(":memory:");
  initSchema(db);
  seedLanguages(db);
});

describe("steps repo", () => {
  it("inserts a step and returns it with absorbed=0", () => {
    const step = insertStep(db, {
      ...sample,
      language_id: 1,
      step_date: "2026-05-31",
    });
    expect(step.id).toBeGreaterThan(0);
    expect(step.absorbed).toBe(0);
    expect(step.result_text).toBe("こんにちは、みんな");
  });

  it("lists recent steps most-recent last, limited", () => {
    insertStep(db, {
      ...sample,
      result_text: "A",
      language_id: 1,
      step_date: "2026-05-29",
    });
    insertStep(db, {
      ...sample,
      result_text: "B",
      language_id: 1,
      step_date: "2026-05-30",
    });
    insertStep(db, {
      ...sample,
      result_text: "C",
      language_id: 1,
      step_date: "2026-05-31",
    });
    const recent = recentSteps(db, 1, 2);
    expect(recent.map((s) => s.result_text)).toEqual(["B", "C"]);
  });

  it("marks a step absorbed", () => {
    const step = insertStep(db, {
      ...sample,
      language_id: 1,
      step_date: "2026-05-31",
    });
    markAbsorbed(db, step.id);
    expect(getStep(db, step.id)?.absorbed).toBe(1);
  });

  it("looks up a language by id", () => {
    expect(getLanguage(db, 1)?.code).toBe("ja");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- tests/repo/steps.test.ts`
Expected: FAIL — module `lib/repo/steps` not found.

- [ ] **Step 3: Implement `lib/repo/steps.ts`**

```ts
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
         result_translation, new_word, new_word_reading, new_word_meaning, explanation)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- tests/repo/steps.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/repo/steps.ts tests/repo/steps.test.ts
git commit -m "feat: add steps repository"
```

---

## Task 5: Language packs

**Files:**

- Create: `lib/lang/types.ts`, `lib/lang/ja.ts`, `lib/lang/index.ts`, `tests/lang.test.ts`

- [ ] **Step 1: Write the failing test**

`tests/lang.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { getLanguagePack } from "../lib/lang";

describe("language packs", () => {
  it("returns the Japanese pack", () => {
    const pack = getLanguagePack("ja");
    expect(pack.name).toBe("Japanese");
    expect(pack.readingLabel).toBe("Rōmaji");
    expect(pack.promptHints.length).toBeGreaterThan(0);
  });

  it("throws on an unknown language code", () => {
    expect(() => getLanguagePack("xx")).toThrow();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- tests/lang.test.ts`
Expected: FAIL — module `lib/lang` not found.

- [ ] **Step 3: Implement `lib/lang/types.ts`**

```ts
export interface LanguagePack {
  code: string;
  name: string;
  /** Label for the phonetic reading column, e.g. "Rōmaji" or "Pinyin". */
  readingLabel: string;
  /** Language-specific guidance injected into the AI prompt. */
  promptHints: string;
}
```

- [ ] **Step 4: Implement `lib/lang/ja.ts`**

```ts
import type { LanguagePack } from "./types";

export const ja: LanguagePack = {
  code: "ja",
  name: "Japanese",
  readingLabel: "Rōmaji",
  promptHints:
    "Write Japanese in natural kana/kanji as a beginner would encounter it. " +
    "Provide the reading in rōmaji. Prefer everyday, high-frequency words and " +
    "short, natural phrases.",
};
```

- [ ] **Step 5: Implement `lib/lang/index.ts`**

```ts
import type { LanguagePack } from "./types";
import { ja } from "./ja";

const PACKS: Record<string, LanguagePack> = { ja };

export function getLanguagePack(code: string): LanguagePack {
  const pack = PACKS[code];
  if (!pack) throw new Error(`Unknown language pack: ${code}`);
  return pack;
}

export type { LanguagePack };
```

- [ ] **Step 6: Run the test to verify it passes**

Run: `npm test -- tests/lang.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 7: Commit**

```bash
git add lib/lang tests/lang.test.ts
git commit -m "feat: add pluggable language packs with Japanese pack"
```

---

## Task 6: AI prompt builder

**Files:**

- Create: `lib/ai.ts`, `tests/ai-prompt.test.ts`

- [ ] **Step 1: Write the failing test**

`tests/ai-prompt.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { buildPrompt } from "../lib/ai";
import { ja } from "../lib/lang/ja";
import type { KnownItem, Step } from "../lib/types";

const known: KnownItem[] = [
  {
    id: 1,
    language_id: 1,
    term: "こんにちは",
    reading: "konnichiwa",
    meaning: "hello",
    source: "manual",
    created_at: "2026-05-31",
  },
];

const recent: Step[] = [];

describe("buildPrompt", () => {
  it("includes known terms, the one-new-word rule, and JSON instruction", () => {
    const prompt = buildPrompt(known, recent, ja);
    expect(prompt).toContain("こんにちは");
    expect(prompt).toContain("EXACTLY ONE");
    expect(prompt.toLowerCase()).toContain("json");
    expect(prompt).toContain("Rōmaji");
  });

  it("notes when there is no recent chain", () => {
    const prompt = buildPrompt(known, recent, ja);
    expect(prompt).toContain("(none yet)");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- tests/ai-prompt.test.ts`
Expected: FAIL — `buildPrompt` not exported.

- [ ] **Step 3: Implement `buildPrompt` in `lib/ai.ts`**

```ts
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- tests/ai-prompt.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/ai.ts tests/ai-prompt.test.ts
git commit -m "feat: add AI prompt builder"
```

---

## Task 7: AI response parser/validator

**Files:**

- Modify: `lib/ai.ts`
- Create: `tests/ai-parse.test.ts`

- [ ] **Step 1: Write the failing test**

`tests/ai-parse.test.ts`:

````ts
import { describe, it, expect } from "vitest";
import { parseStepResponse } from "../lib/ai";

const valid = JSON.stringify({
  type: "extend",
  anchor_item_id: 1,
  result_text: "こんにちは、みんな",
  result_reading: "konnichiwa, minna",
  result_translation: "hello, everyone",
  new_word: "みんな",
  new_word_reading: "minna",
  new_word_meaning: "everyone",
  explanation: "Greets a group.",
});

describe("parseStepResponse", () => {
  it("parses a valid JSON object", () => {
    const r = parseStepResponse(valid);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.new_word).toBe("みんな");
  });

  it("parses JSON wrapped in markdown code fences", () => {
    const r = parseStepResponse("```json\n" + valid + "\n```");
    expect(r.ok).toBe(true);
  });

  it("rejects a missing required field", () => {
    const obj = JSON.parse(valid);
    delete obj.new_word;
    const r = parseStepResponse(JSON.stringify(obj));
    expect(r.ok).toBe(false);
  });

  it("rejects an invalid type value", () => {
    const obj = JSON.parse(valid);
    obj.type = "rewrite";
    const r = parseStepResponse(JSON.stringify(obj));
    expect(r.ok).toBe(false);
  });

  it("rejects non-JSON text", () => {
    const r = parseStepResponse("Sorry, I cannot do that.");
    expect(r.ok).toBe(false);
  });
});
````

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- tests/ai-parse.test.ts`
Expected: FAIL — `parseStepResponse` not exported.

- [ ] **Step 3: Add `parseStepResponse` to `lib/ai.ts`**

Append to `lib/ai.ts`:

````ts
export type ParseResult =
  | { ok: true; value: StepResult }
  | { ok: false; error: string };

const STRING_FIELDS: (keyof StepResult)[] = [
  "result_text",
  "result_reading",
  "result_translation",
  "new_word",
  "new_word_reading",
  "new_word_meaning",
  "explanation",
];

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
  if (typeof obj !== "object" || obj === null) {
    return { ok: false, error: "Response was not a JSON object." };
  }
  if (obj.type !== "extend" && obj.type !== "branch") {
    return { ok: false, error: "Field 'type' must be 'extend' or 'branch'." };
  }
  if (typeof obj.anchor_item_id !== "number") {
    return { ok: false, error: "Field 'anchor_item_id' must be a number." };
  }
  for (const f of STRING_FIELDS) {
    if (typeof obj[f] !== "string" || obj[f].trim() === "") {
      return { ok: false, error: `Field '${f}' must be a non-empty string.` };
    }
  }
  const value: StepResult = {
    type: obj.type,
    anchor_item_id: obj.anchor_item_id,
    result_text: obj.result_text,
    result_reading: obj.result_reading,
    result_translation: obj.result_translation,
    new_word: obj.new_word,
    new_word_reading: obj.new_word_reading,
    new_word_meaning: obj.new_word_meaning,
    explanation: obj.explanation,
  };
  return { ok: true, value };
}
````

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- tests/ai-parse.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/ai.ts tests/ai-parse.test.ts
git commit -m "feat: add AI response parser with validation"
```

---

## Task 8: AI generateStep orchestrator

**Files:**

- Modify: `lib/ai.ts`
- Create: `tests/ai-generate.test.ts`

- [ ] **Step 1: Write the failing test**

`tests/ai-generate.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { generateStep, type AiClient } from "../lib/ai";
import { ja } from "../lib/lang/ja";
import type { KnownItem } from "../lib/types";

const known: KnownItem[] = [
  {
    id: 1,
    language_id: 1,
    term: "こんにちは",
    reading: "konnichiwa",
    meaning: "hello",
    source: "manual",
    created_at: "2026-05-31",
  },
];

const validJson = JSON.stringify({
  type: "extend",
  anchor_item_id: 1,
  result_text: "こんにちは、みんな",
  result_reading: "konnichiwa, minna",
  result_translation: "hello, everyone",
  new_word: "みんな",
  new_word_reading: "minna",
  new_word_meaning: "everyone",
  explanation: "Greets a group.",
});

describe("generateStep", () => {
  it("returns the parsed step on a valid response", async () => {
    const client: AiClient = { generate: async () => validJson };
    const r = await generateStep(client, known, [], ja);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.new_word).toBe("みんな");
  });

  it("returns an error when the client throws", async () => {
    const client: AiClient = {
      generate: async () => {
        throw new Error("network down");
      },
    };
    const r = await generateStep(client, known, [], ja);
    expect(r.ok).toBe(false);
  });

  it("returns an error on a malformed response", async () => {
    const client: AiClient = { generate: async () => "not json" };
    const r = await generateStep(client, known, [], ja);
    expect(r.ok).toBe(false);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- tests/ai-generate.test.ts`
Expected: FAIL — `generateStep`/`AiClient` not exported.

- [ ] **Step 3: Add `AiClient` and `generateStep` to `lib/ai.ts`**

Append to `lib/ai.ts`:

```ts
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
    return { ok: false, error: `AI request failed: ${(e as Error).message}` };
  }
  return parseStepResponse(text);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- tests/ai-generate.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/ai.ts tests/ai-generate.test.ts
git commit -m "feat: add generateStep orchestrator with injectable client"
```

---

## Task 9: Real Anthropic client

**Files:**

- Create: `lib/anthropic.ts`

> No automated test: this is a thin adapter over the network SDK, exercised manually in Task 13. Logic that needs testing lives in `lib/ai.ts` (already covered).

- [ ] **Step 1: Implement `lib/anthropic.ts`**

```ts
import Anthropic from "@anthropic-ai/sdk";
import type { AiClient } from "./ai";

const MODEL = "claude-sonnet-4-6";

export function createAnthropicClient(): AiClient {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set.");
  const client = new Anthropic({ apiKey });

  return {
    async generate(prompt: string): Promise<string> {
      const msg = await client.messages.create({
        model: MODEL,
        max_tokens: 1024,
        messages: [{ role: "user", content: prompt }],
      });
      const block = msg.content.find((b) => b.type === "text");
      return block && block.type === "text" ? block.text : "";
    },
  };
}
```

- [ ] **Step 2: Verify it compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add lib/anthropic.ts
git commit -m "feat: add Anthropic-backed AI client"
```

---

## Task 10: Service layer (runStep + absorbStep)

**Files:**

- Create: `lib/service.ts`, `tests/service.test.ts`

- [ ] **Step 1: Write the failing test**

`tests/service.test.ts`:

```ts
import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initSchema, seedLanguages, seedKnown } from "../lib/db";
import { runStep, absorbStep } from "../lib/service";
import { listKnown } from "../lib/repo/known";
import { recentSteps } from "../lib/repo/steps";
import type { AiClient } from "../lib/ai";

let db: Database.Database;

const validJson = JSON.stringify({
  type: "extend",
  anchor_item_id: 1,
  result_text: "こんにちは、みんな",
  result_reading: "konnichiwa, minna",
  result_translation: "hello, everyone",
  new_word: "みんな",
  new_word_reading: "minna",
  new_word_meaning: "everyone",
  explanation: "Greets a group.",
});

beforeEach(() => {
  db = new Database(":memory:");
  initSchema(db);
  seedLanguages(db);
  seedKnown(db);
});

describe("runStep", () => {
  it("persists and returns a step on success", async () => {
    const client: AiClient = { generate: async () => validJson };
    const r = await runStep(db, client, 1, "2026-05-31");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.step.result_text).toBe("こんにちは、みんな");
    expect(recentSteps(db, 1, 5).length).toBe(1);
  });

  it("returns an error and persists nothing on failure", async () => {
    const client: AiClient = { generate: async () => "broken" };
    const r = await runStep(db, client, 1, "2026-05-31");
    expect(r.ok).toBe(false);
    expect(recentSteps(db, 1, 5).length).toBe(0);
  });
});

describe("absorbStep", () => {
  it("adds the new word to known items and marks the step absorbed", async () => {
    const client: AiClient = { generate: async () => validJson };
    const r = await runStep(db, client, 1, "2026-05-31");
    if (!r.ok) throw new Error("setup failed");
    const before = listKnown(db, 1).length;
    const added = absorbStep(db, r.step.id);
    expect(added?.term).toBe("みんな");
    expect(added?.source).toBe("expansion");
    expect(listKnown(db, 1).length).toBe(before + 1);
    expect(recentSteps(db, 1, 5)[0].absorbed).toBe(1);
  });

  it("returns null for an unknown step id", () => {
    expect(absorbStep(db, 999)).toBeNull();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- tests/service.test.ts`
Expected: FAIL — module `lib/service` not found.

- [ ] **Step 3: Implement `lib/service.ts`**

```ts
import type { DB } from "./db";
import type { AiClient } from "./ai";
import type { KnownItem, Step } from "./types";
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
  const pack = getLanguagePack(lang.code);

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
  const item = createKnown(db, {
    language_id: step.language_id,
    term: step.new_word,
    reading: step.new_word_reading,
    meaning: step.new_word_meaning,
    source: "expansion",
  });
  markAbsorbed(db, stepId);
  return item;
}

export { getKnown };
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- tests/service.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Run the full suite**

Run: `npm test`
Expected: PASS (all tests green).

- [ ] **Step 6: Commit**

```bash
git add lib/service.ts tests/service.test.ts
git commit -m "feat: add service layer for running and absorbing steps"
```

---

## Task 11: API routes

**Files:**

- Create: `app/api/known/route.ts`, `app/api/known/[id]/route.ts`, `app/api/step/route.ts`, `app/api/absorb/route.ts`

> Logic is already tested via the service/repo layers. These are thin adapters; verified end-to-end in Task 13.

- [ ] **Step 1: Implement `app/api/known/route.ts`**

```ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { listKnown, createKnown } from "@/lib/repo/known";

const LANGUAGE_ID = 1;

export async function GET() {
  const items = listKnown(getDb(), LANGUAGE_ID);
  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  const body = await req.json();
  const { term, reading, meaning } = body ?? {};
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
  });
  return NextResponse.json({ item }, { status: 201 });
}
```

- [ ] **Step 2: Implement `app/api/known/[id]/route.ts`**

```ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { updateKnown, deleteKnown } from "@/lib/repo/known";

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json();
  const { term, reading, meaning } = body ?? {};
  if (!term || !reading || !meaning) {
    return NextResponse.json(
      { error: "term, reading, and meaning are required." },
      { status: 400 },
    );
  }
  const item = updateKnown(getDb(), Number(id), { term, reading, meaning });
  if (!item) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json({ item });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ok = deleteKnown(getDb(), Number(id));
  if (!ok) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 3: Implement `app/api/step/route.ts`**

```ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { runStep } from "@/lib/service";
import { createAnthropicClient } from "@/lib/anthropic";

const LANGUAGE_ID = 1;

export async function POST() {
  const today = new Date().toISOString().slice(0, 10);
  let client;
  try {
    client = createAnthropicClient();
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
  const result = await runStep(getDb(), client, LANGUAGE_ID, today);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }
  return NextResponse.json({ step: result.step });
}
```

- [ ] **Step 4: Implement `app/api/absorb/route.ts`**

```ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { absorbStep } from "@/lib/service";

export async function POST(req: Request) {
  const body = await req.json();
  const stepId = Number(body?.step_id);
  if (!stepId) {
    return NextResponse.json(
      { error: "step_id is required." },
      { status: 400 },
    );
  }
  const item = absorbStep(getDb(), stepId);
  if (!item)
    return NextResponse.json({ error: "Step not found." }, { status: 404 });
  return NextResponse.json({ item }, { status: 201 });
}
```

- [ ] **Step 5: Verify it compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add app/api
git commit -m "feat: add API routes for known items, steps, and absorb"
```

---

## Task 12: Today page UI

**Files:**

- Create: `app/layout.tsx`, `app/page.tsx`, `app/globals.css`

> UI is verified manually with the dev server (Step 5). The logic it calls is already tested.

- [ ] **Step 1: Implement `app/globals.css`**

```css
* {
  box-sizing: border-box;
}
body {
  font-family: system-ui, sans-serif;
  margin: 0;
  background: #faf8f5;
  color: #222;
}
main {
  max-width: 640px;
  margin: 0 auto;
  padding: 24px;
}
nav {
  display: flex;
  gap: 16px;
  padding: 16px 24px;
  border-bottom: 1px solid #e5e0d8;
}
nav a {
  text-decoration: none;
  color: #6b4f2a;
  font-weight: 600;
}
button {
  font: inherit;
  padding: 10px 16px;
  border-radius: 8px;
  border: none;
  background: #6b4f2a;
  color: white;
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.card {
  background: white;
  border: 1px solid #e5e0d8;
  border-radius: 12px;
  padding: 16px;
  margin: 16px 0;
}
.term {
  font-size: 1.4rem;
}
.reading {
  color: #888;
}
.error {
  color: #b00020;
}
ul {
  padding-left: 18px;
}
```

- [ ] **Step 2: Implement `app/layout.tsx`**

```tsx
import "./globals.css";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata = { title: "Everyday Japanese" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav>
          <Link href="/">Today</Link>
          <Link href="/words">My Words</Link>
        </nav>
        <main>{children}</main>
      </body>
    </html>
  );
}
```

- [ ] **Step 3: Implement `app/page.tsx`**

```tsx
"use client";
import { useEffect, useState } from "react";
import type { KnownItem, Step } from "@/lib/types";

export default function TodayPage() {
  const [known, setKnown] = useState<KnownItem[]>([]);
  const [step, setStep] = useState<Step | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadKnown() {
    const res = await fetch("/api/known");
    const data = await res.json();
    setKnown(data.items ?? []);
  }

  useEffect(() => {
    loadKnown();
  }, []);

  async function nextStep() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/step", { method: "POST" });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Could not generate a step.");
      else setStep(data.step);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }

  async function absorb() {
    if (!step) return;
    const res = await fetch("/api/absorb", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step_id: step.id }),
    });
    if (res.ok) {
      setStep({ ...step, absorbed: 1 });
      loadKnown();
    }
  }

  return (
    <div>
      <h1>Today</h1>
      <button onClick={nextStep} disabled={loading}>
        {loading ? "Thinking…" : "Next step"}
      </button>
      {error && <p className="error">{error}</p>}

      {step && (
        <div className="card">
          <div className="term">{step.result_text}</div>
          <div className="reading">{step.result_reading}</div>
          <div>{step.result_translation}</div>
          <p>
            <strong>New word:</strong> {step.new_word} ({step.new_word_reading})
            — {step.new_word_meaning}
          </p>
          <p>{step.explanation}</p>
          <button onClick={absorb} disabled={step.absorbed === 1}>
            {step.absorbed === 1 ? "Absorbed ✓" : "Absorb this word"}
          </button>
        </div>
      )}

      <h2>Words you know ({known.length})</h2>
      <ul>
        {known.map((k) => (
          <li key={k.id}>
            {k.term} ({k.reading}) — {k.meaning}
          </li>
        ))}
      </ul>
    </div>
  );
}
```

- [ ] **Step 4: Create an env file for local run**

Run:

```bash
cp .env.example .env
```

Then edit `.env` and set a real `ANTHROPIC_API_KEY`.

- [ ] **Step 5: Manually verify the Today page**

Run: `npm run dev`
Open http://localhost:3000. Expected:

- Five seeded words listed under "Words you know (5)".
- Clicking **Next step** shows a generated phrase with a new word and explanation.
- Clicking **Absorb this word** adds it to the list (count increases) and the button reads "Absorbed ✓".

- [ ] **Step 6: Commit**

```bash
git add app/layout.tsx app/page.tsx app/globals.css
git commit -m "feat: add Today page with next-step and absorb flow"
```

---

## Task 13: Words management page

**Files:**

- Create: `app/words/page.tsx`

> UI verified manually (Step 4); underlying CRUD is tested in Task 3.

- [ ] **Step 1: Implement `app/words/page.tsx`**

```tsx
"use client";
import { useEffect, useState } from "react";
import type { KnownItem } from "@/lib/types";

const EMPTY = { term: "", reading: "", meaning: "" };

export default function WordsPage() {
  const [items, setItems] = useState<KnownItem[]>([]);
  const [form, setForm] = useState(EMPTY);

  async function load() {
    const res = await fetch("/api/known");
    const data = await res.json();
    setItems(data.items ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!form.term || !form.reading || !form.meaning) return;
    await fetch("/api/known", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setForm(EMPTY);
    load();
  }

  async function remove(id: number) {
    await fetch(`/api/known/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div>
      <h1>My Words</h1>
      <form onSubmit={add} className="card">
        <input
          placeholder="Term (e.g. 猫)"
          value={form.term}
          onChange={(e) => setForm({ ...form, term: e.target.value })}
        />{" "}
        <input
          placeholder="Reading (e.g. neko)"
          value={form.reading}
          onChange={(e) => setForm({ ...form, reading: e.target.value })}
        />{" "}
        <input
          placeholder="Meaning (e.g. cat)"
          value={form.meaning}
          onChange={(e) => setForm({ ...form, meaning: e.target.value })}
        />{" "}
        <button type="submit">Add</button>
      </form>

      <ul>
        {items.map((k) => (
          <li key={k.id}>
            {k.term} ({k.reading}) — {k.meaning} <small>[{k.source}]</small>{" "}
            <button onClick={() => remove(k.id)}>Delete</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

- [ ] **Step 2: Verify it compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Run the full test suite**

Run: `npm test`
Expected: PASS (all tests green).

- [ ] **Step 4: Manually verify the Words page**

Run: `npm run dev` (if not already running). Open http://localhost:3000/words. Expected:

- The five seeded words appear, marked `[manual]`.
- Adding a word (term/reading/meaning) makes it appear in the list and on the Today page.
- Deleting a word removes it.
- Words absorbed from the Today page appear here marked `[expansion]`.

- [ ] **Step 5: Commit**

```bash
git add app/words/page.tsx
git commit -m "feat: add words management page"
```

---

## Done

At this point the MVP is complete: seed-backed known-word list, on-demand AI expansion steps (extend/branch, one new word at a time), absorb-into-known flow, and full CRUD — all over a language-agnostic core ready for the next language pack.

**Deferred fast-follows (not in this plan):** Web Push daily reminders, auth/multi-user, audio/TTS, progress stats, a second language pack (e.g. Chinese / pinyin).
