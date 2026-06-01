// Pure geometry for the spinning word-cards. No canvas dependency, so the spin
// math, per-card phase, and level-of-detail are unit-testable in isolation.
// The canvas drawing that consumes these lives in UniverseCanvas.tsx.

/** Radians advanced per millisecond. ~6s for a full 360° flip. */
export const CARD_SPEED = (Math.PI * 2) / 6000;

/** Half-width of the edge-on band (in |cos θ|) where the card reads as a glint. */
export const EDGE_BAND = 0.06;

/** Zoom level at/below which a node draws as a compact chip instead of a full card. */
export const FULL_SCALE = 1.2;

export type CardFace = "front" | "back" | "edge";
export type CardLevel = "chip" | "full";

/**
 * A stable phase offset per node id so cards don't all flip in unison.
 * Deterministic and spread across [0, 2π) via a small integer hash.
 */
export function cardPhase(id: number): number {
  const h = ((id * 2654435761) % 1000) / 1000; // golden-ratio knuth hash, normalized
  return h * Math.PI * 2;
}

/** Resolve the visible face and horizontal squash for a given spin angle. */
export function spinAt(theta: number): { face: CardFace; widthFactor: number } {
  const c = Math.cos(theta);
  const widthFactor = Math.abs(c);
  if (widthFactor < EDGE_BAND) return { face: "edge", widthFactor };
  return { face: c > 0 ? "front" : "back", widthFactor };
}

/** The spin state of a node's card at time `now` (ms), accounting for its phase. */
export function cardSpin(
  now: number,
  id: number,
): { face: CardFace; widthFactor: number } {
  return spinAt(now * CARD_SPEED + cardPhase(id));
}

/** Full card when zoomed in or for just-discovered (transient) nodes; else a chip. */
export function cardLevel(scale: number, transient: boolean): CardLevel {
  return transient || scale > FULL_SCALE ? "full" : "chip";
}
