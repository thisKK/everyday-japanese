"use client";
import { Compass, Search, Plus, User, Sparkles } from "lucide-react";
import type { Tab } from "@/lib/universe/nav";

interface Props {
  activeTab: Tab;
  onSelect: (tab: Tab) => void;
  onGenerate: () => void;
  generating: boolean;
  error: string | null;
}

const ICON = { explore: Compass, search: Search, add: Plus, profile: User };
const LABEL = {
  explore: "Explore",
  search: "Search",
  add: "Add",
  profile: "Profile",
};

// Thumb-zone navigation: four tabs around a raised Generate FAB. The universe
// is the page, so this bar is the only persistent chrome.
export default function BottomNav({
  activeTab,
  onSelect,
  onGenerate,
  generating,
  error,
}: Props) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center">
      <nav className="glass pointer-events-auto relative flex w-full items-stretch justify-around border-t border-white/10 px-2 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] sm:mb-4 sm:w-auto sm:gap-3 sm:rounded-full sm:border sm:px-5">
        <TabButton
          tab="explore"
          active={activeTab === "explore"}
          onSelect={onSelect}
        />
        <TabButton
          tab="search"
          active={activeTab === "search"}
          onSelect={onSelect}
        />
        <div className="w-16 shrink-0" aria-hidden />
        <TabButton tab="add" active={activeTab === "add"} onSelect={onSelect} />
        <TabButton
          tab="profile"
          active={activeTab === "profile"}
          onSelect={onSelect}
        />

        {error && (
          <p className="absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-red-500/20 px-3 py-1 text-xs text-red-200">
            {error}
          </p>
        )}

        <button
          aria-label="Generate next word"
          onClick={onGenerate}
          disabled={generating}
          className="absolute -top-6 left-1/2 flex h-16 w-16 -translate-x-1/2 items-center justify-center rounded-full border-4 border-space-900 bg-gradient-to-br from-[#7d8cff] to-[#4b5bd6] text-white shadow-[0_8px_24px_rgba(91,108,255,0.6)] transition active:scale-95 disabled:opacity-80"
        >
          <Sparkles className={generating ? "animate-pulse" : ""} size={26} />
        </button>
      </nav>
    </div>
  );
}

function TabButton({
  tab,
  active,
  onSelect,
}: {
  tab: Tab;
  active: boolean;
  onSelect: (tab: Tab) => void;
}) {
  const Icon = ICON[tab];
  return (
    <button
      onClick={() => onSelect(tab)}
      aria-current={active ? "page" : undefined}
      className={`flex min-w-[56px] flex-col items-center gap-1 py-1 text-[10px] tracking-wide transition ${
        active ? "text-star" : "text-[#8b95c9]"
      }`}
    >
      <Icon size={20} />
      {LABEL[tab]}
    </button>
  );
}
