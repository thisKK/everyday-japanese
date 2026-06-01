# Mobile Universe Interactions (Sub-project 2) — Design

**Date:** 2026-06-01
**Status:** Approved, ready for planning

## Context

Sub-project 2 of the mobile-first redesign. It adds touch gestures and
level-of-detail to the universe map, building on the mobile shell (sub-project

1. and the spinning flip-card nodes already in `UniverseCanvas`.

The graph library (`react-force-graph-2d`, via d3-zoom) already provides
**pan (drag)** and **pinch-zoom** on touch, `minZoom`/`maxZoom`, and tap
hit-testing. This sub-project builds only what the library does not: node-aware
double-tap and long-press, and a density/LOD system so the map stays smooth and
uncluttered from 100 to 1000+ words (important because we kept the always-on
flip cards).

Decisions taken during brainstorming:

- **Density:** importance thinning (zoomed out, only the most relevant nodes are
  cards; the rest are dots; more resolve in as you zoom).
- **Long-press:** tap-to-toggle (latches the relationship view; tap empty space
  to exit).
- **Double-tap:** focuses a node (center + zoom); on empty space, zooms in toward
  the point.
- Settled already: single tap = inspect, pinch = zoom, drag = pan.

## Goals

- Node-aware double-tap (focus) and long-press (reveal relationships).
- Importance thinning + 3-tier LOD (dot → chip → full) so rendering scales.
- Viewport culling so off-screen nodes cost nothing.
- A relationship-highlight view that dims everything except a word's neighbors.

## Non-Goals

- No data/API changes; no shell changes.
- No change to card _content_ or the flip animation (sub-project 1's work).
- No 3D inspect/discovery/absorption flows (sub-projects 3–5). Single tap still
  opens today's `StarDetail`.
- No new force-simulation behavior; clustering stays as-is.

## Gesture Layer

A pointer-event layer on the canvas wrapper that coexists with d3-zoom by only
synthesizing gestures from **stationary** touches; any meaningful movement is
left to d3 (pan/pinch unchanged).

| Gesture                   | Detection                                  | Action                                                            |
| ------------------------- | ------------------------------------------ | ----------------------------------------------------------------- |
| Single tap                | down→up, no move, no 2nd tap within ~250ms | Inspect: existing `onNodeClick` → `StarDetail` (3D card later)    |
| Double tap                | 2nd tap within ~250ms and small distance   | Node → `centerAt` + `zoom` to focus; empty → zoom in toward point |
| Long-press                | ~500ms held, stationary, on a node         | Latch relationship view                                           |
| Tap empty (while latched) | single tap on background                   | Exit relationship view                                            |

Hit-testing converts the touch point with `fgRef.screen2GraphCoords(x, y)` then
runs a pure nearest-node search. The library's own click/dblclick handling is
disabled (to avoid double-firing) while its pan and pinch remain enabled.

## Importance Thinning + LOD

Every node renders at one of three tiers, chosen by zoom **and** importance:

- **dot** — cheap glowing point (today's rendering).
- **chip** — small flip-card, term only.
- **full** — full flip-card (term/reading ↔ meaning).

Zoomed out, only top-ranked nodes earn chip/full; the rest are dots. As `scale`
rises, the threshold lowers and more nodes resolve into cards. Importance =
link-degree + recency; transient (just-discovered) nodes are always `full`.
Ranks are computed once per `nodes`/`links` change via `useMemo`, never per
frame.

This supersedes the current `cardLevel(scale, transient)` from
`lib/universe/card.ts`: the new `lodTier` adds the `dot` tier and the importance
input. `card.ts` keeps the spin math; tier selection moves to `lib/universe/lod.ts`.

## Viewport Culling

In the draw callback, nodes outside the visible area plus a margin are skipped
entirely. Visible bounds are derived from the camera store (`x, y, k` in
`lib/universe/camera.ts`) and the canvas size. This is the largest per-frame
saving at scale.

## Relationship Highlight

While latched on a node, its connected nodes and links glow and everything else
dims. Membership comes from a pure `relatedSet(nodeId, links)`; the canvas reads
the active set (and the focused id) and reduces alpha for non-members.

## Pure Modules (the testable core)

`lib/universe/lod.ts`

- `rankImportance(nodes, links): Map<number, number>` — normalized rank per node
  id from degree + recency.
- `lodTier(scale: number, rank: number, transient: boolean): "dot" | "chip" | "full"`.
- `isVisible(node, camera, viewport, margin): boolean`.

`lib/universe/gestures.ts`

- `nearestNode(gx, gy, nodes, hitRadius): GraphNode | null`.
- `isDoubleTap(prev, next, maxDelay, maxDist): boolean` — where `prev`/`next` are
  `{ t, x, y }` taps.
- `relatedSet(nodeId: number, links): Set<number>`.

`UniverseCanvas` consumes these. The canvas drawing and pointer wiring remain in
the component (no React component-test harness exists; verified by running the
app), consistent with the rest of the canvas code.

## Testing

- `tests/lod.test.ts` — `rankImportance` (degree + recency ordering, transient
  handling), `lodTier` across zoom × rank × transient, `isVisible` for on/off
  screen and margin edges.
- `tests/gestures.test.ts` — `nearestNode` within vs outside hit radius and
  picking the closest; `isDoubleTap` for within/over delay and within/over
  distance; `relatedSet` membership from links (both link directions).
- Touch feel (pan/pinch coexistence, focus, latch) verified by running the app.

## Risks / Notes

- The gesture layer must not eat the pan gesture; mitigation is acting only on
  stationary touches and leaving movement to d3. Confirm pan/pinch feel when
  running it.
- Importance thinning changes what is visible at a given zoom; thresholds are
  tunable constants in `lod.ts` and may need a pass against real data.
- Disabling the library's dblclick zoom is required so double-tap focus is not
  fought by an automatic zoom; pinch/wheel zoom stay enabled.
