"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { categoryColor } from "@/lib/universe/categories";
import type { GraphNode } from "@/lib/universe/types";

interface Props {
  node: GraphNode | null;
  onClose: () => void;
  onDelete: (id: number) => void;
}

export default function StarDetail({ node, onClose, onDelete }: Props) {
  return (
    <AnimatePresence>
      {node && !node.transient && (
        <motion.aside
          key={node.id}
          initial={{ x: -320, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: -320, opacity: 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 26 }}
          className="glass fixed bottom-4 left-4 z-20 w-[300px] rounded-2xl p-5"
        >
          <div
            className="mb-2 inline-block rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wider"
            style={{
              background: categoryColor(node.category) + "33",
              color: categoryColor(node.category),
            }}
          >
            {node.category}
          </div>
          <div className="font-jp text-3xl font-bold">{node.term}</div>
          <div className="mt-1 text-sm text-[#9aa6d6]">
            {node.reading} — {node.meaning}
          </div>
          <div className="mt-4 flex gap-2">
            <Button
              variant="ghost"
              onClick={onClose}
              className="flex-1 text-[#9aa6d6]"
            >
              Close
            </Button>
            <Button
              variant="ghost"
              onClick={() => onDelete(node.id)}
              className="text-red-300 hover:bg-red-500/10"
            >
              Remove
            </Button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
