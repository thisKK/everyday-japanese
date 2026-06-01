import { describe, it, expect } from "vitest";
import { initialNav, openTab, closeSheet } from "../lib/universe/nav";

describe("initialNav", () => {
  it("starts on Explore with no sheet open", () => {
    expect(initialNav()).toEqual({ activeTab: "explore", sheet: null });
  });
});

describe("openTab", () => {
  it("opens the matching sheet and marks the tab active for sheet-backed tabs", () => {
    expect(openTab(initialNav(), "search")).toEqual({
      activeTab: "search",
      sheet: "search",
    });
    expect(openTab(initialNav(), "add")).toEqual({
      activeTab: "add",
      sheet: "add",
    });
    expect(openTab(initialNav(), "profile")).toEqual({
      activeTab: "profile",
      sheet: "profile",
    });
  });

  it("returns to Explore and closes any open sheet when Explore is selected", () => {
    const open = openTab(initialNav(), "search");
    expect(openTab(open, "explore")).toEqual({
      activeTab: "explore",
      sheet: null,
    });
  });

  it("switching directly between sheet tabs swaps the open sheet", () => {
    const search = openTab(initialNav(), "search");
    expect(openTab(search, "add")).toEqual({ activeTab: "add", sheet: "add" });
  });

  it("does not mutate the input state", () => {
    const state = initialNav();
    openTab(state, "search");
    expect(state).toEqual({ activeTab: "explore", sheet: null });
  });
});

describe("closeSheet", () => {
  it("closes the sheet and returns to Explore", () => {
    const open = openTab(initialNav(), "profile");
    expect(closeSheet(open)).toEqual({ activeTab: "explore", sheet: null });
  });

  it("is a no-op shape when nothing is open", () => {
    expect(closeSheet(initialNav())).toEqual({
      activeTab: "explore",
      sheet: null,
    });
  });
});
