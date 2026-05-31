# Everyday Japanese — Vocabulary Universe Frontend Design

**Date:** 2026-05-31
**Status:** Approved design (pending final spec review)

## 1. Overview

A complete frontend redesign. The current UI is two plain pages — "Today" (the
expansion loop) and "My Words" (a list). This redesign replaces both with a
single, immersive **Vocabulary Universe**: the user's vocabulary rendered as a
living, drifting galaxy of connected word-stars rather than a list or database.

The emotional goal: the user should feel they are **cultivating and expanding a
living language universe**, watching their knowledge grow, evolve, and connect —
not memorizing flashcards or managing a list.

The universe **is** the product. The existing expansion engine (generate one new
word → absorb it) is preserved exactly, but reframed as an act of **discovery**:
a new star emerges from outside the known universe, drifts toward where it
belongs, lights up its connections to words the user already knows, and — on
absorb — settles permanently into its cluster as the universe gently expands.

### Worked example of the loop

- User presses **Generate next word** → a new star (好き) emerges from beyond the
  field and drifts toward the "feelings/food" cluster.
- Gold connections animate in from its anchor words (猫, です) already in the
  universe, communicating: _"this grows from what you already know."_
- A glass **DiscoveryPanel** shows the word, reading, meaning, example sentence,
  and why it is natural, with an **Absorb** action.
- On **Absorb**: the star settles into its cluster, the connections become
  permanent, the core word count smoothly ticks up, and the universe subtly
  expands.

## 2. Goals & Non-Goals

**Goals**

- Make vocabulary feel **alive** — drifting, clustering, connected — not stored.
- Preserve the existing expansion-engine loop (generate → absorb) unchanged in
  behavior; only its presentation changes.
- Visualize **real** relationships: clusters by semantic topic, connections by
  the actual lineage of how each word was learned (hybrid).
- Premium, elegant, minimal, slightly magical. Calm and rewarding, never
  gamified (no XP bars, no streaks-as-pressure, no flashcards).
- Responsive: feel native on both desktop and phone.

**Non-Goals (out of scope for this redesign)**

- Changing the AI expansion algorithm or the `lib/` service logic, beyond
  carrying a new `category` field through it.
- Authentication / multi-user, audio/TTS, Web Push (still deferred).
- Full 3D fly-through graph (we use a 2D graph over a 3D backdrop; see §4). The
  graph layer is structured so a future swap to 3D is possible without rewriting
  data/animation logic.

## 3. Frontend Tech Stack

Each technology is chosen for a specific responsibility; they layer together.

- **Shadcn UI** — all traditional interface chrome: buttons, dialogs/modals,
  side & detail panels, search, command palette, settings, language selection,
  forms/inputs, tooltips/popovers. Clean and minimal; must never visually
  compete with the universe.
- **Tailwind CSS** — primary styling/layout system: responsive layout,
  typography, spacing, color tokens, dark mode, glassmorphism, visual hierarchy.
- **React Force Graph (`ForceGraph2D`)** — the core visualization engine: word
  nodes, lineage links, automatic cluster organization via forces, physics
  drift, zoom/pan/exploration. The most important technology in the app.
- **Three.js** — the immersive atmosphere _behind_ the graph: starfield, nebula,
  ambient particles, glow, depth and parallax-on-pan. Transforms the graph into
  a personal language galaxy.
- **Framer Motion** — all meaningful transitions: word discovery (emerge),
  absorption (settle), vocabulary count tick-up, cluster formation, panel/UI
  transitions, hover, and reward feedback. Calm and intelligent, not gamified.

All three rendering layers are client-only, mounted via `next/dynamic` with
`ssr: false`.

## 4. Architecture (layered)

```
┌─ DOM overlays (Shadcn + Tailwind glass, animated by Framer Motion)
│    LanguageCore · DiscoveryPanel · StarDetail · Search · CommandPalette · Settings
├─ Graph layer — ForceGraph2D on a TRANSPARENT canvas
│    word-stars, lineage links, cluster forces, drift, zoom/pan, click hit-testing
└─ Atmosphere — Three.js scene (full-bleed, behind everything)
     starfield · nebula · ambient particles · depth/parallax driven by graph camera
```

**Why 2D graph over 3D backdrop:** `ForceGraph2D` gives razor-sharp Japanese text
labels, trivial DOM-panel anchoring, and excellent performance at our scale
(tens → hundreds of words). The Three.js layer supplies the immersive depth. A
full-3D `ForceGraph3D` graph was considered but rejected for this iteration
(softer 3D-sprite text, fiddly DOM-panel anchoring to moving 3D nodes). The graph
layer sits behind a small interface so a later 3D swap won't require rewriting the
data or animation logic.

**Parallax linkage:** the graph's camera (pan/zoom transform) is published to the
Three.js layer so the nebula/starfield parallaxes subtly as the user explores,
binding the two layers into one world.

## 5. Data Model Changes (SQLite, additive)

Two nullable columns are added to `known_items` via the existing `migrate()` path
(idempotent `ALTER TABLE ... ADD COLUMN`, guarded so re-runs are safe):

| column                 | type    | notes                                                                                                                             |
| ---------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `category`             | TEXT    | Semantic topic (e.g. `food`, `family`, `travel`). AI-assigned. Drives cluster grouping and node color. Nullable until backfilled. |
| `learned_from_item_id` | INTEGER | FK → `known_items(id)`. Set on absorb to the step's `anchor_item_id`. Defines the lineage edge. Null for seed/manual roots.       |

No other schema changes. `steps` is unchanged.

**Backfill:** a one-time, idempotent routine (run alongside migration, or via a
small admin endpoint) assigns a `category` to existing un-categorized
`known_items` using the AI, and sets `learned_from_item_id` for words created by
expansion by matching `steps.new_word` → `known_items.term` within a language.

## 6. Graph Model

- **Nodes** = `known_items`. Visual size/glow can reflect recency or connection
  count; color reflects `category`.
- **Edges (links)** = `learned_from_item_id` → parent. These are the glowing
  lineage lines ("this grew from that"). Seed/manual words are roots (no parent).
- **Clusters** = `category`. A custom d3 force (e.g. a per-category centroid
  attractor, or `forceCluster`-style grouping) pulls same-topic nodes together so
  food words gather, family words gather, etc. Each topic gets a constellation
  color from the Tailwind token palette.
- **Drift** = the force simulation is kept gently "warm" (low alpha target / tiny
  jitter force) so the universe is calmly alive at rest.

## 7. API

- **`GET /api/universe`** _(new)_ — returns the whole universe in one payload for
  first paint: `{ nodes: KnownItemNode[], edges: Edge[], metrics: CoreMetrics }`.
  - `KnownItemNode` = `KnownItem` + `category`.
  - `Edge` = `{ source: known_item_id, target: learned_from_item_id }`.
  - `CoreMetrics` = see §8.
- **`POST /api/step`** _(augmented)_ — step generation also returns a `category`
  for the new word. Response shape additively extended; existing fields kept.
- **`POST /api/absorb`** _(augmented)_ — on absorb, the new `known_item` is created
  with its `category` and `learned_from_item_id = step.anchor_item_id`.
- **`POST /api/known`** _(kept, augmented)_ — manual add now also assigns a
  `category` (AI or user-chosen). Manual adds are roots.
- **`DELETE /api/known/:id`** _(kept)_ — removing a star; children become roots
  (their `learned_from_item_id` is cleared / set null) to avoid dangling edges.

## 8. Language Core (central metrics)

The `LanguageCore` is the central orb overlay. It shows:

- **Words known** — `COUNT(known_items)` for the active language. The primary,
  largest figure; tick-up animated by Framer Motion on absorb.
- **Phrases** — count of absorbed `steps` (example sentences the user has built).
- **Momentum** — words added in the last 7 days (e.g. "+12 this week"). Calm
  encouragement, not a streak.
- **Coverage** — known words ÷ a milestone target (default JLPT N5 ≈ 800),
  rendered as e.g. "N5 · 31%". Target is a constant, easily adjusted; advances to
  the next milestone (N4, …) as coverage completes.

## 9. Screens, Components & Interactions

The app is a single route, `/` (the Universe). "My Words" management dissolves
into the universe.

**Components**

- `UniverseCanvas` — composes the three layers; owns graph state (nodes/edges),
  the force simulation config, camera transform, and the fly-in/absorb
  animations. Exposes imperative hooks for "emerge", "highlight links", "settle".
- `AtmosphereLayer` — the Three.js scene (starfield, nebula, particles), subscribed
  to the graph camera for parallax.
- `LanguageCore` — central orb overlay (§8), animated counts.
- `GenerateButton` — Shadcn button; calls `/api/step`; triggers the emerge
  animation and opens the DiscoveryPanel.
- `DiscoveryPanel` — Shadcn/glass side panel: word, reading, meaning, example
  sentence (with the new word highlighted), why-it's-natural explanation, and
  **Absorb**. Slides in via Framer Motion; on absorb runs the settle sequence.
- `StarDetail` — click any existing star → Shadcn panel/popover with its info,
  reading, meaning, lineage, and **delete**. This is where "My Words" management
  now lives.
- `SearchBar` — Shadcn search to find and focus (center/zoom) a star.
- `CommandPalette` — ⌘K Shadcn command palette for power navigation (generate,
  search, add, settings, language). _Optional / can be deferred if scope-trimmed._
- `AddWordDialog` — Shadcn dialog/form to manually inject a star (root node).
- `SettingsDialog` / `LanguageSelect` — Shadcn dialogs.

**Discovery → Absorb sequence (Framer Motion + graph imperative API)**

1. Generate: new star spawns at a point outside the current bounding field, with
   reduced opacity/scale.
2. It animates toward its target cluster centroid; anchor links draw in with a
   gold highlight; related known stars pulse briefly.
3. DiscoveryPanel slides in with the details.
4. Absorb: the star scales/settles to full presence and is committed to the
   simulation; gold links become the permanent lineage color; the core count
   ticks up; the simulation re-heats briefly so the whole universe gently
   reorganizes/expands; panel slides out.
5. Cancel/dismiss without absorbing: the transient star fades back out; no data
   is written (matches current behavior where a step exists but is unabsorbed).

## 10. Testing

Consistent with the existing pattern: business logic lives in `lib/` pure
functions, tested with the in-memory SQLite DB + fake `AiClient`.

- **Unit-tested in `lib/`:** edge derivation from `learned_from_item_id`, cluster
  assignment, core-metrics computation (words/phrases/momentum/coverage),
  category-carrying through step generation and absorb, child re-rooting on
  delete, and migration/backfill idempotency.
- **API routes** remain thin adapters, tested for shape and error handling
  (including the new `/api/universe`).
- **Canvas / Three.js / animation layers** are verified manually (no automated
  rendering tests), as today.

## 11. Build / Setup Notes

- Add Tailwind CSS (v4) to the Next.js app and initialize Shadcn UI (components
  generated into the repo, not a runtime dep).
- Add dependencies: `react-force-graph` (for `ForceGraph2D`), `three`,
  `framer-motion`, and Shadcn's peer deps (Radix, `class-variance-authority`,
  `tailwind-merge`, `lucide-react`).
- All visual layers are dynamically imported with `ssr: false` to avoid SSR of
  canvas/WebGL.
- Dark mode is the default and primary theme (Deep Space aesthetic).

## 12. Visual Direction

**Deep Space:** dark cosmic field (deep indigo → near-black radial), glowing
word-stars, colored constellations per topic, gold highlight for new-discovery
connections, glassmorphic panels. Calm, elegant, premium, slightly magical. The
Three.js nebula/particles provide depth; motion is slow and organic.
