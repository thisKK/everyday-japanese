"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { useUniverse } from "@/hooks/useUniverse";
import { initialNav, openTab, closeSheet, type Tab } from "@/lib/universe/nav";
import LanguageCore from "./LanguageCore";
import DiscoveryPanel from "./DiscoveryPanel";
import StarDetail from "./StarDetail";
import SearchBar from "./SearchBar";
import AddWordForm from "./AddWordForm";
import ProfileSheet from "./ProfileSheet";
import Sheet from "./Sheet";
import BottomNav from "./BottomNav";
import type { GraphNode } from "@/lib/universe/types";

const AtmosphereLayer = dynamic(() => import("./AtmosphereLayer"), {
  ssr: false,
});
const UniverseCanvas = dynamic(() => import("./UniverseCanvas"), {
  ssr: false,
});

export default function UniverseApp() {
  const u = useUniverse();
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [focusId, setFocusId] = useState<number | null>(null);
  const [nav, setNav] = useState(initialNav);

  const selectTab = (tab: Tab) => setNav((s) => openTab(s, tab));
  const close = () => setNav(closeSheet);

  return (
    <div className="fixed inset-0">
      <AtmosphereLayer />
      <div className="fixed inset-0 z-0">
        <UniverseCanvas
          nodes={u.nodes}
          links={u.links}
          focusId={focusId}
          onNodeClick={(n) => setSelected(n)}
        />
      </div>

      <LanguageCore metrics={u.metrics} />

      {/* discovery + detail panels stay as today; replaced by 3D flows later */}
      <DiscoveryPanel
        step={u.pendingStep}
        onAbsorb={u.absorb}
        onDismiss={u.dismiss}
      />
      <StarDetail
        node={selected}
        onClose={() => setSelected(null)}
        onDelete={async (id) => {
          await u.deleteWord(id);
          setSelected(null);
        }}
      />

      {/* bottom-sheet surfaces */}
      <Sheet
        open={nav.sheet === "search"}
        onClose={close}
        title="Search your universe"
      >
        <SearchBar
          nodes={u.nodes}
          onFocus={(id) => setFocusId(id)}
          onDone={close}
        />
      </Sheet>
      <Sheet open={nav.sheet === "add"} onClose={close} title="Add a word">
        <AddWordForm onAdd={u.addWord} onDone={close} />
      </Sheet>
      <Sheet
        open={nav.sheet === "profile"}
        onClose={close}
        title="Your universe"
      >
        <ProfileSheet metrics={u.metrics} />
      </Sheet>

      <BottomNav
        activeTab={nav.activeTab}
        onSelect={selectTab}
        onGenerate={u.generate}
        generating={u.generating}
        error={u.error}
      />
    </div>
  );
}
