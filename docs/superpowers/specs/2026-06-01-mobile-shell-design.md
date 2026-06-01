# Mobile-First Shell (Sub-project 1 of the Universe Redesign) — Design

**Date:** 2026-06-01
**Status:** Approved, ready for planning

## Context

This is the first of five sub-projects in the mobile-first redesign of the
Vocabulary Universe. The full vision (one-handed mobile experience, 3D flashcard
inspect/discovery/absorption flows, gesture navigation, scalability to 1000+
words) is decomposed into:

1. **Mobile-first shell** ← this spec
2. Mobile universe interactions (gestures, focus-over-density, LOD)
3. 3D flashcard core + Word Inspection flow
4. New Word Discovery flow
5. Word Absorption flow

Sub-projects 3–5 depend on the 3D card from #3. This spec delivers the frame and
navigation chrome everything else sits inside.

**Decision carried from decomposition:** universe nodes keep the always-on flip
cards built previously (`UniverseCanvas`), _and_ modal 3D cards layer on top in
later sub-projects. The shell does not change node rendering.

## Goals

- A one-handed, mobile-first layout: all primary actions reachable by a single
  thumb in the bottom zone.
- Edge-to-edge immersive universe; the universe is the main screen.
- Reposition existing actions (Search, Add, Generate) into the new frame without
  changing their underlying behavior.
- Add the navigation scaffolding (bottom nav, bottom sheets) that later
  sub-projects plug into.
- Desktop is a responsive enhancement, not the design target.

## Non-Goals

- No 3D flashcard, inspect, discovery, or absorption flows (sub-projects 3–5).
  Tapping a node still opens today's `StarDetail`; Generate still shows today's
  `DiscoveryPanel`.
- No advanced gestures (pinch, double-tap focus, long-press) — sub-project 2.
- No real Profile/Settings features — Profile is a stub sheet for now.
- No change to node rendering, force simulation, links, or the API/data layer.

## Layout

Top to bottom, mobile-first:

- **No top bar.** `UniverseCanvas` + `AtmosphereLayer` fill the screen
  edge-to-edge. Viewport uses `viewport-fit=cover`; layout respects safe-area
  insets.
- **Center:** the existing `LanguageCore` (glowing planet: Words Known, phrases,
  coverage), unchanged.
- **Universe:** existing `UniverseCanvas` as the background; pan/zoom as today.
- **Bottom tab bar** in the thumb zone, 5 slots with a raised center FAB:
  `Explore · Search · ✧ Generate · Add · Profile`. Padded for the home-indicator
  safe area.

## Controls (wiring existing behavior)

| Control              | Action                                                                                                      |
| -------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Explore**          | Home. Closes any open sheet; returns to the bare universe. Active tab by default.                           |
| **Search**           | Opens a bottom sheet hosting the current `SearchBar` logic (focus-on-result preserved).                     |
| **✧ Generate (FAB)** | Calls `u.generate`; preserves the "Discovering…" busy state and error text; `DiscoveryPanel` still appears. |
| **Add**              | Opens a bottom sheet hosting the current `AddWordDialog` form (`u.addWord`).                                |
| **Profile**          | Opens a bottom sheet stub: metrics recap + placeholder Settings section.                                    |

Exactly one sheet is open at a time; opening a sheet sets the active tab;
"Explore" / dismiss closes the sheet.

## Components

**New**

- `components/universe/BottomNav.tsx` — tab bar + raised Generate FAB. Props:
  active tab, handlers, and Generate busy/error state. Safe-area padding.
- `components/universe/Sheet.tsx` — reusable bottom sheet: framer-motion
  slide-up, drag/swipe-down to dismiss, backdrop tap to close. (framer-motion is
  already a dependency.)
- `components/universe/ProfileSheet.tsx` — stub: metrics recap + Settings
  placeholder.

**Refactored**

- `SearchBar` and `AddWordDialog` become _sheet contents_ (rendered inside
  `Sheet`) instead of a top-anchored field and a centered dialog.
- `components/universe/UniverseApp.tsx` — owns `activeTab` and `openSheet`
  state; composes `LanguageCore`, `UniverseCanvas`, `BottomNav`, the sheets, and
  the still-present `DiscoveryPanel` / `StarDetail`. Old top bar removed.
- `app/layout.tsx` — add a `viewport` export (`width=device-width`,
  `viewport-fit=cover`).
- `app/globals.css` — safe-area inset usage for the bottom nav.

## Navigation State (the testable unit)

The only non-presentational logic is navigation state: which tab is active,
which sheet (if any) is open, and their mutual exclusivity. Extract it into a
pure module so it is unit-testable in isolation:

- `lib/universe/nav.ts`
  - `type Tab = "explore" | "search" | "add" | "profile"`
  - `type Sheet = "search" | "add" | "profile" | null`
  - `type NavState = { activeTab: Tab; sheet: Sheet }`
  - `initialNav(): NavState` — `{ activeTab: "explore", sheet: null }`
  - `openTab(state, tab): NavState` — selecting a sheet-backed tab opens its
    sheet and marks it active; selecting "explore" closes any sheet.
  - `closeSheet(state): NavState` — closes the sheet and returns to "explore".
  - Generate is a FAB action, not a tab, so it does not change `activeTab` or
    `sheet`.

`UniverseApp` uses `useReducer`/state over these helpers.

## Responsive Enhancement (desktop)

- The bottom bar constrains to a max-width and centers as a floating pill.
- Sheets render as a centered panel rather than a full-width bottom sheet.
- Mobile remains the design target; desktop simply adapts via Tailwind
  breakpoints.

## Testing

- **`tests/nav.test.ts`** (new): Vitest unit tests for `lib/universe/nav.ts` —
  `initialNav`, `openTab` for each tab (incl. "explore" closing a sheet),
  `closeSheet`, and that Generate-style actions don't touch nav state. Matches
  the existing pure-logic test style (`tests/universe.test.ts`,
  `tests/card.test.ts`).
- Presentational components (`BottomNav`, `Sheet`, `ProfileSheet`, refactored
  sheet contents) are verified by running the app. The repo has no React
  component-test harness and this sub-project does not add one.

## Risks / Notes

- Always-on flip-card nodes are heavier on mobile at high word counts; the LOD
  chip mode mitigates it and the dedicated scalability work is sub-project 2.
- `Sheet` drag-to-dismiss must not fight the universe's pan gesture; since the
  sheet sits above a backdrop that captures input while open, there is no
  conflict in this sub-project. Universe gestures are sub-project 2.
- Disabling browser pinch-zoom is deferred to sub-project 2 (where canvas
  gestures are designed), to avoid prematurely constraining accessibility here.
