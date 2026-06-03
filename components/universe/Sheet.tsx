"use client";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import type { ReactNode } from "react";

interface Props {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

// A mobile-first bottom sheet: slides up from the thumb zone, swipe-down or
// backdrop-tap to dismiss. On wider screens it constrains and centers itself.
export default function Sheet({ open, onClose, title, children }: Props) {
  function handleDragEnd(_e: unknown, info: PanInfo) {
    if (info.offset.y > 120 || info.velocity.y > 500) onClose();
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-30 flex items-end justify-center sm:items-center">
          <motion.div
            className="absolute inset-0 bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            className="glass relative w-full rounded-t-3xl p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] text-star sm:mb-0 sm:w-[420px] sm:rounded-3xl sm:pb-5"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 34 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={handleDragEnd}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-white/25" />
            {title && (
              <h2 className="mb-3 text-center text-sm font-semibold tracking-wide text-star">
                {title}
              </h2>
            )}
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
