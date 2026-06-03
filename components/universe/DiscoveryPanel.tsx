"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import type { Step } from "@/lib/universe/types";

interface Props {
  step: Step | null;
  onAbsorb: () => void;
  onDismiss: () => void;
}

export default function DiscoveryPanel({ step, onAbsorb, onDismiss }: Props) {
  return (
    <AnimatePresence>
      {step && (
        <motion.aside
          key={step.id}
          initial={{ x: 360, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 360, opacity: 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 26 }}
          className="glass fixed bottom-4 right-4 z-20 w-[320px] rounded-2xl p-5"
        >
          <div className="mb-2 text-[11px] uppercase tracking-widest text-[#ffd166]">
            ✦ New discovery
          </div>
          <div className="font-jp text-3xl font-bold leading-tight">
            {step.new_word}
          </div>
          <div className="mt-1 text-sm text-[#9aa6d6]">
            {step.new_word_reading} — {step.new_word_meaning}
          </div>
          <div className="mt-3 rounded-lg bg-white/5 p-3 text-sm">
            <span className="font-jp">{step.result_text}</span>
            <div className="mt-1 text-[11px] text-[#9aa6d6]">
              {step.result_translation}
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-[#aab3d6]">
            {step.explanation}
          </p>
          <div className="mt-4 flex gap-2">
            <Button
              onClick={onAbsorb}
              className="flex-1 bg-gradient-to-r from-[#ffd166] to-[#ff9f5b] font-bold text-[#1a1300] hover:opacity-90"
            >
              ✦ Absorb into universe
            </Button>
            <Button
              variant="ghost"
              onClick={onDismiss}
              className="text-[#9aa6d6]"
            >
              Later
            </Button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
