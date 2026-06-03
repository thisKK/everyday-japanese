"use client";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import type { GraphNode } from "@/lib/universe/types";

interface Props {
  nodes: GraphNode[];
  onFocus: (id: number) => void;
  onDone: () => void;
}

// Search content for the bottom sheet: full-width field + result list. Focusing
// a result centers it in the universe and closes the sheet.
export default function SearchBar({ nodes, onFocus, onDone }: Props) {
  const [q, setQ] = useState("");
  const matches = useMemo(() => {
    if (!q.trim()) return [];
    const t = q.trim().toLowerCase();
    return nodes
      .filter(
        (n) =>
          n.term.toLowerCase().includes(t) ||
          n.reading.toLowerCase().includes(t) ||
          n.meaning.toLowerCase().includes(t),
      )
      .slice(0, 6);
  }, [q, nodes]);

  return (
    <div className="w-full">
      <Input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="🔍 Search your universe…"
        className="glass border-white/15 text-star placeholder:text-[#aab3d6]"
      />
      {matches.length > 0 && (
        <ul className="mt-2 w-full overflow-hidden rounded-xl bg-white/5">
          {matches.map((m) => (
            <li key={m.id}>
              <button
                className="block w-full px-3 py-3 text-left text-sm hover:bg-white/10"
                onClick={() => {
                  onFocus(m.id);
                  onDone();
                }}
              >
                <span className="font-jp">{m.term}</span>{" "}
                <span className="text-[#9aa6d6]">— {m.meaning}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
