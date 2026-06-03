# Spinning Word-Cards in the Vocabulary Universe — Design

**Date:** 2026-06-01
**Status:** Approved, ready for planning

## Summary

Replace the glowing-dot rendering of each vocabulary node in the Vocabulary
Universe with a spinning 3D-looking "HUD card" that carries the word's content:
the Japanese term, how to say it (reading), and its meaning. The card performs a
full 360° flip on its own axis — front face shows the term + reading, back face
shows the meaning — while the universe's existing layout and motion are left
unchanged.

## Goals

- Each node renders as a sci-fi "HUD chip" card instead of a dot.
- The card spins a full 360° on its vertical axis (a flip), revealing a back
  face as it turns.
- Front face: `term` (large) + `reading`. Back face: `meaning`.
- The change is visually self-contained: the force simulation, clustering,
  links, search-focus, central core, and atmosphere all behave exactly as they
  do today.

## Non-Goals

- No change to the arrangement/motion of nodes (no orbital rings, no new
  clustering). The force-graph layout stays as-is.
- No data model changes. Cards read fields that already exist on every node.
- No switch to a 3D rendering engine or a separate DOM/CSS-3D overlay layer.

## Constraints & Context

- The universe is drawn on a **2D canvas** via `react-force-graph-2d`'s
  `nodeCanvasObject` callback (`components/universe/UniverseCanvas.tsx`).
- The graph runs continuously warm (`cooldownTime={Infinity}`), so
  `nodeCanvasObject` is invoked every animation frame. This is the animation
  clock — no new render loop or React state is needed.
- Each node is a `GraphNode extends KnownItem` and already carries `term`,
  `reading`, `meaning`, `category`, plus a `transient` flag for
  generated-but-not-yet-absorbed stars (`lib/universe/types.ts`).
- Category color and angle helpers exist in `lib/universe/categories.ts`.

## Rendering Approach: Canvas "2.5D flip"

Chosen over a real CSS-3D overlay because the requirement is "keep everything
the same, just change the card UI." We keep `ForceGraph2D` and rewrite only the
per-node draw call.

The full 360° spin is simulated by scaling the card's **width** over time while
keeping its height fixed, and swapping which face is drawn:

- Let `θ = now * SPEED + phase(node.id)`.
- `c = cos(θ)`; horizontal scale factor `w = |c|`.
- `c ≥ 0` → draw the **front** face (term + reading).
- `c < 0` → draw the **back** face (meaning), drawn upright (never mirrored).
- As `|c| → 0` the card is edge-on: draw a thin bright vertical glint instead of
  a face.
- `phase(node.id)` desynchronizes cards so they don't all flip in unison.
- Period ≈ 6s (`SPEED` chosen accordingly).

Because we redraw the appropriate face rather than negatively transforming the
canvas, text on both faces stays readable (not mirrored).

## Card Visual (style C — sci-fi HUD chip)

- Rounded dark-glass rectangle: `rgba(8,12,30,~0.8)` fill.
- Cyan border + cyan corner brackets (four L-shaped marks).
- Outer glow tinted by the node's `categoryColor(category)`.
- **Front:** `term` large, centered (Hiragino Kaku Gothic ProN / system-ui);
  `reading` smaller, beneath it; a thin divider.
- **Back:** `meaning`, centered.
- **Transient nodes** keep today's "new star" treatment — gold/white accent and
  brackets — so freshly generated words still read as not-yet-absorbed.

## Level of Detail

Reuses the existing zoom gate (today labels appear only when `scale > 1.2` or
the node is transient) to avoid clutter and overdraw:

- **Zoomed out** (low `scale`): a small flipping chip showing only the `term`
  glyph — roughly today's dot footprint, still animated.
- **Zoomed in** (`scale > ~1.2`, or transient): the full card with front/back
  text, divider, and corner brackets.

Card dimensions are divided by `Math.sqrt(scale)` so they stay visually stable
across zoom, matching the existing node-radius treatment.

## Code Organization

- **`lib/universe/card.ts`** (new): pure helpers, no canvas dependency —
  - `cardPhase(id: number): number`
  - `cardSpin(now: number, id: number): { face: "front" | "back" | "edge"; widthFactor: number }`
  - `cardLevel(scale: number, transient: boolean): "chip" | "full"`
  - any geometry constants (base width/height, speed, period, edge threshold).
- **`components/universe/UniverseCanvas.tsx`**: `nodeCanvasObject` calls the
  helpers and performs the canvas drawing (brackets, glass, text, glint). The
  glow/link/focus/camera code is untouched.

## Testing

- **`tests/universe.test.ts`** (extend) or a sibling test file: Vitest unit
  tests for the pure helpers in `lib/universe/card.ts`:
  - `cardPhase` is deterministic per id and spreads ids across the cycle.
  - `cardSpin` selects `front` for `cos θ ≥ edge`, `back` for `cos θ ≤ -edge`,
    `edge` in the thin band between; `widthFactor` equals `|cos θ|`.
  - `cardLevel` returns `full` when `scale > threshold` or `transient`, else
    `chip`.
- The canvas drawing in the component stays un-unit-tested, consistent with the
  current approach (the existing `nodeCanvasObject` has no unit tests).

## Risks / Notes

- Text-heavy cards cost more per frame than dots; the LOD chip mode keeps the
  zoomed-out (many-nodes) case cheap. If profiling later shows pressure, the
  chip mode can drop text entirely.
- `performance.now()` is the animation clock; it is monotonic and requires no
  state, so re-renders and React strict-mode double-invocation are harmless.
