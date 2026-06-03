"use client";
import { motion, useSpring, useTransform } from "framer-motion";
import { useEffect } from "react";
import type { CoreMetrics } from "@/lib/universe/types";

function AnimatedNumber({ value }: { value: number }) {
  const spring = useSpring(value, { stiffness: 80, damping: 18 });
  const text = useTransform(spring, (v) => Math.round(v).toLocaleString());
  useEffect(() => {
    spring.set(value);
  }, [value, spring]);
  return <motion.span>{text}</motion.span>;
}

export default function LanguageCore({
  metrics,
}: {
  metrics: CoreMetrics | null;
}) {
  if (!metrics) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        className="flex h-36 w-36 flex-col items-center justify-center rounded-full text-center text-white"
        style={{
          background: "radial-gradient(circle, #aeb8ff, #5b6cff 70%)",
          boxShadow: "0 0 60px rgba(91,108,255,0.55)",
        }}
      >
        <div className="text-3xl font-extrabold leading-none">
          <AnimatedNumber value={metrics.wordsKnown} />
        </div>
        <div className="mt-0.5 text-[9px] tracking-widest opacity-85">
          WORDS KNOWN
        </div>
        <div className="mt-1.5 text-[10px] opacity-80">
          {metrics.phrases} phrases · +{metrics.addedThisWeek} this week
        </div>
        <div className="mt-0.5 text-[9px] tracking-wider opacity-70">
          {metrics.coverage.label} · {metrics.coverage.percent}% COVERAGE
        </div>
      </motion.div>
    </div>
  );
}
