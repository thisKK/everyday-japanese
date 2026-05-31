"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useUniverse } from "@/hooks/useUniverse";
import LanguageCore from "./LanguageCore";
import DiscoveryPanel from "./DiscoveryPanel";
import StarDetail from "./StarDetail";
import SearchBar from "./SearchBar";
import AddWordDialog from "./AddWordDialog";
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

      {/* top bar */}
      <div className="fixed left-4 right-4 top-4 z-20 flex items-center gap-3">
        <SearchBar nodes={u.nodes} onFocus={(id) => setFocusId(id)} />
        <div className="ml-auto">
          <AddWordDialog onAdd={u.addWord} />
        </div>
      </div>

      {/* generate */}
      <div className="fixed bottom-4 left-1/2 z-20 -translate-x-1/2">
        <Button
          onClick={u.generate}
          disabled={u.generating}
          className="rounded-xl bg-accent px-6 py-6 text-base font-bold text-white shadow-[0_8px_24px_rgba(91,108,255,0.5)]"
        >
          {u.generating ? "Discovering…" : "＋ Generate next word"}
        </Button>
        {u.error && (
          <p className="mt-2 text-center text-sm text-red-300">{u.error}</p>
        )}
      </div>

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
    </div>
  );
}
