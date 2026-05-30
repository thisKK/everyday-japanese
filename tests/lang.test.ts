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
