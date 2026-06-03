import { describe, it, expect } from "vitest";
import {
  cardPhase,
  spinAt,
  cardSpin,
  cardLevel,
  CARD_SPEED,
  FULL_SCALE,
} from "../lib/universe/card";

describe("cardPhase", () => {
  it("is deterministic per id", () => {
    expect(cardPhase(7)).toBe(cardPhase(7));
  });

  it("falls within [0, 2π)", () => {
    for (const id of [0, 1, 2, 13, 99, 1000]) {
      const p = cardPhase(id);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThan(Math.PI * 2);
    }
  });

  it("spreads ids across the cycle rather than collapsing them", () => {
    const phases = new Set([1, 2, 3, 4, 5, 6, 7, 8].map(cardPhase));
    expect(phases.size).toBeGreaterThan(1);
  });
});

describe("spinAt", () => {
  it("shows the front face, full width, when facing the camera", () => {
    const s = spinAt(0);
    expect(s.face).toBe("front");
    expect(s.widthFactor).toBeCloseTo(1);
  });

  it("shows the back face, full width, half a turn around", () => {
    const s = spinAt(Math.PI);
    expect(s.face).toBe("back");
    expect(s.widthFactor).toBeCloseTo(1);
  });

  it("is edge-on with near-zero width at a quarter turn", () => {
    const s = spinAt(Math.PI / 2);
    expect(s.face).toBe("edge");
    expect(s.widthFactor).toBeCloseTo(0);
  });

  it("scales width by the absolute cosine of the angle", () => {
    expect(spinAt(Math.PI / 3).widthFactor).toBeCloseTo(0.5);
  });
});

describe("cardSpin", () => {
  it("composes the per-id phase with the time-driven angle", () => {
    const now = 1234;
    const id = 9;
    const theta = now * CARD_SPEED + cardPhase(id);
    expect(cardSpin(now, id)).toEqual(spinAt(theta));
  });
});

describe("cardLevel", () => {
  it("renders the full card when zoomed in past the threshold", () => {
    expect(cardLevel(FULL_SCALE + 0.5, false)).toBe("full");
  });

  it("renders a compact chip when zoomed out", () => {
    expect(cardLevel(0.5, false)).toBe("chip");
  });

  it("always renders the full card for transient (just-discovered) nodes", () => {
    expect(cardLevel(0.1, true)).toBe("full");
  });
});
