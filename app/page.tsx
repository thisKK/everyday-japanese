"use client";
import { useEffect, useState } from "react";
import type { KnownItem, Step } from "@/lib/types";

export default function TodayPage() {
  const [known, setKnown] = useState<KnownItem[]>([]);
  const [step, setStep] = useState<Step | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadKnown() {
    const res = await fetch("/api/known");
    const data = await res.json();
    setKnown(data.items ?? []);
  }

  useEffect(() => {
    loadKnown();
  }, []);

  async function nextStep() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/step", { method: "POST" });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Could not generate a step.");
      else setStep(data.step);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }

  async function absorb() {
    if (!step) return;
    setError("");
    try {
      const res = await fetch("/api/absorb", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step_id: step.id }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Could not absorb this word.");
        return;
      }
      setStep({ ...step, absorbed: 1 });
      loadKnown();
    } catch {
      setError("Could not reach the server.");
    }
  }

  return (
    <div>
      <h1>Today</h1>
      <button onClick={nextStep} disabled={loading}>
        {loading ? "Thinking…" : "Next step"}
      </button>
      {error && <p className="error">{error}</p>}

      {step && (
        <div className="card">
          <div className="term">{step.result_text}</div>
          <div className="reading">{step.result_reading}</div>
          <div>{step.result_translation}</div>
          <p>
            <strong>New word:</strong> {step.new_word} ({step.new_word_reading})
            — {step.new_word_meaning}
          </p>
          <p>{step.explanation}</p>
          <button onClick={absorb} disabled={step.absorbed === 1}>
            {step.absorbed === 1 ? "Absorbed ✓" : "Absorb this word"}
          </button>
        </div>
      )}

      <h2>Words you know ({known.length})</h2>
      <ul>
        {known.map((k) => (
          <li key={k.id}>
            {k.term} ({k.reading}) — {k.meaning}
          </li>
        ))}
      </ul>
    </div>
  );
}
