# Everyday Japanese

A single-user web app for growing a language **one tiny step at a time**. You keep
a list of words and phrases you already know; each time you press **Next step**,
Claude builds slightly more natural language by adding **exactly one simple new
word** — either _extending_ your current phrase or _branching_ a known word into a
fresh short sentence — and explains why it's natural. You then **absorb** that new
word into what you know.

Japanese is the first language, but the architecture is language-agnostic
(pluggable language packs), so others (e.g. Chinese) can be added without a schema
change.

- **Design spec:** `docs/superpowers/specs/2026-05-31-everyday-japanese-design.md`
- **Implementation plan:** `docs/superpowers/plans/2026-05-31-everyday-japanese-mvp.md`

## Tech stack

- **Next.js 15** (App Router) + **React 19** + **TypeScript**
- **SQLite** via `better-sqlite3` — embedded, file-based; no separate DB server
- **Anthropic Claude API** (`@anthropic-ai/sdk`, model `claude-sonnet-4-6`)
- **Vitest** for tests

## Prerequisites

- Node.js 20+
- An **Anthropic API key** (required only for the "Next step" generation; the rest
  of the app works without it)

## Configuration

Copy the example env file and fill in your key:

```bash
cp .env.example .env
```

`.env`:

```
ANTHROPIC_API_KEY=sk-ant-...
DB_PATH=data/app.db
```

- `ANTHROPIC_API_KEY` — your Anthropic key. Without it, `POST /api/step` returns a
  500 and the UI shows an error; browsing and managing words still work.
- `DB_PATH` — where the SQLite file lives (default `data/app.db`). The schema is
  created and five beginner words are seeded automatically on first run.

## Running locally

```bash
npm install      # install dependencies
npm run dev      # start the dev server at http://localhost:3000
```

Open http://localhost:3000:

- **Today** — your known words, the **Next step** button, and **Absorb**.
- **My Words** — add / delete vocabulary (seeded words are tagged `[manual]`,
  absorbed words `[expansion]`).

## Tests

```bash
npm test         # run the Vitest suite (in-memory SQLite, fake AI client)
```

## Type-check and production build

```bash
npx tsc --noEmit   # type-check
npm run build      # production build
npm start          # serve the production build at http://localhost:3000
```

## Running with Docker

> **About the database:** this app uses SQLite, an _embedded_ file-based database —
> there is no database server to start. The Compose setup runs the app and stores
> the SQLite file in a named volume so your data persists across restarts.

1. Put your key in a `.env` file next to `docker-compose.yml`:

   ```
   ANTHROPIC_API_KEY=sk-ant-...
   ```

2. Build and start:

   ```bash
   docker compose up --build
   ```

   The app is available at http://localhost:3000. The database lives in the
   `everyday-japanese-data` volume (mounted at `/app/data`) and is seeded on first
   start.

3. Stop (data is preserved):

   ```bash
   docker compose down
   ```

   To also delete the stored vocabulary, remove the volume:

   ```bash
   docker compose down -v
   ```

> `better-sqlite3` is a native module. When no prebuilt binary matches the image
> platform it compiles from source, so the `deps` stage installs `python3`,
> `make`, and `g++` for that. This makes the build robust across platforms at the
> cost of a slightly longer first build.

## Project layout

```
app/                 Next.js App Router
  page.tsx           Today page (known words, Next step, Absorb)
  words/page.tsx     Manage known words
  api/               Route handlers: known (CRUD), step, absorb
lib/
  db.ts              SQLite schema, seed, connection singleton
  types.ts           Shared types (KnownItem, Step, StepResult)
  repo/              Data access (known.ts, steps.ts)
  lang/              Pluggable language packs (types, ja, registry)
  ai.ts              Prompt builder, response parser/validator, generateStep
  anthropic.ts       Real Claude-backed AiClient (only file importing the SDK)
  service.ts         runStep + absorbStep (composes repos + AI)
tests/               Vitest tests mirroring lib/
```

## How a "Next step" works

`Today page → POST /api/step → runStep → generateStep (buildPrompt → Claude →
parseStepResponse) → insertStep → SQLite`. The AI call goes through the injectable
`AiClient` interface, so all logic is unit-tested with a fake client; the network
SDK is confined to `lib/anthropic.ts`. Generation never throws — failures surface
as a clear error and your data is untouched.
