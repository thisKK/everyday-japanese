// Mobile-shell navigation state: which bottom tab is active and which bottom
// sheet (if any) is open. Pure and framer-/React-free so it is unit-testable.
// Generate is a FAB action, not a tab, so it never flows through here.

export type Tab = "explore" | "search" | "add" | "profile";

/** Tabs that open a bottom sheet (everything except the universe itself). */
export type Sheet = "search" | "add" | "profile" | null;

export interface NavState {
  activeTab: Tab;
  sheet: Sheet;
}

export function initialNav(): NavState {
  return { activeTab: "explore", sheet: null };
}

/**
 * Select a bottom tab. A sheet-backed tab opens its sheet and becomes active;
 * "explore" returns to the bare universe and closes any open sheet.
 */
export function openTab(_state: NavState, tab: Tab): NavState {
  if (tab === "explore") return { activeTab: "explore", sheet: null };
  return { activeTab: tab, sheet: tab };
}

/** Dismiss the open sheet and return to Explore. */
export function closeSheet(_state: NavState): NavState {
  return { activeTab: "explore", sheet: null };
}
