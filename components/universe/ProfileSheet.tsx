"use client";
import type { CoreMetrics } from "@/lib/universe/types";

// Stub profile: a recap of the learner's universe plus a placeholder for real
// settings. The full Profile is a later sub-project.
export default function ProfileSheet({
  metrics,
}: {
  metrics: CoreMetrics | null;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat label="Words" value={metrics?.wordsKnown ?? 0} />
        <Stat label="Phrases" value={metrics?.phrases ?? 0} />
        <Stat label="Coverage" value={`${metrics?.coverage.percent ?? 0}%`} />
      </div>
      <div className="rounded-xl bg-white/5 p-4 text-sm text-[#9aa6d6]">
        <div className="mb-1 text-[11px] uppercase tracking-widest text-[#8b95c9]">
          Settings
        </div>
        Theme, language, and account settings are coming soon.
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl bg-white/5 py-3">
      <div className="text-2xl font-bold text-star">{value}</div>
      <div className="text-[10px] uppercase tracking-wider text-[#8b95c9]">
        {label}
      </div>
    </div>
  );
}
