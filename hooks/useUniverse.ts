"use client";
import { useCallback, useEffect, useState } from "react";
import type {
  CoreMetrics,
  GraphLink,
  GraphNode,
  Step,
} from "@/lib/universe/types";

interface UniverseState {
  nodes: GraphNode[];
  links: GraphLink[];
  metrics: CoreMetrics | null;
}

const EMPTY: UniverseState = { nodes: [], links: [], metrics: null };

export function useUniverse() {
  const [state, setState] = useState<UniverseState>(EMPTY);
  const [pendingStep, setPendingStep] = useState<Step | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/universe");
    const data = await res.json();
    setState({
      nodes: (data.nodes ?? []) as GraphNode[],
      links: (data.edges ?? []) as GraphLink[],
      metrics: (data.metrics ?? null) as CoreMetrics | null,
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Generate a step and float a transient star in from outside the field.
  const generate = useCallback(async () => {
    setGenerating(true);
    setError("");
    try {
      const res = await fetch("/api/step", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not generate a step.");
        return;
      }
      const step = data.step as Step;
      setPendingStep(step);
      setState((s) => {
        if (s.nodes.some((n) => n.term === step.new_word)) return s;
        const transient: GraphNode = {
          id: -1,
          language_id: step.language_id,
          term: step.new_word,
          reading: step.new_word_reading,
          meaning: step.new_word_meaning,
          source: "expansion",
          category: step.category,
          learned_from_item_id: step.anchor_item_id || null,
          created_at: "",
          transient: true,
          // spawn far from center so it visibly drifts inward
          x: (Math.random() < 0.5 ? -1 : 1) * (700 + Math.random() * 300),
          y: (Math.random() < 0.5 ? -1 : 1) * (500 + Math.random() * 300),
        };
        const link: GraphLink | null =
          step.anchor_item_id > 0
            ? { source: -1, target: step.anchor_item_id, highlight: true }
            : null;
        return {
          ...s,
          nodes: [...s.nodes, transient],
          links: link ? [...s.links, link] : s.links,
        };
      });
    } catch {
      setError("Could not reach the server.");
    } finally {
      setGenerating(false);
    }
  }, []);

  const dismiss = useCallback(() => {
    setPendingStep(null);
    setState((s) => ({
      ...s,
      nodes: s.nodes.filter((n) => !n.transient),
      links: s.links.filter((l) => !l.highlight),
    }));
  }, []);

  const absorb = useCallback(async () => {
    if (!pendingStep) return;
    setError("");
    try {
      const res = await fetch("/api/absorb", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step_id: pendingStep.id }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Could not absorb this word.");
        return;
      }
      setPendingStep(null);
      await load(); // re-fetch: transient becomes a real node + permanent edge
    } catch {
      setError("Could not reach the server.");
    }
  }, [pendingStep, load]);

  const addWord = useCallback(
    async (input: {
      term: string;
      reading: string;
      meaning: string;
      category?: string;
    }) => {
      const res = await fetch("/api/known", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (res.ok) await load();
      return res.ok;
    },
    [load],
  );

  const deleteWord = useCallback(
    async (id: number) => {
      await fetch(`/api/known/${id}`, { method: "DELETE" });
      await load();
    },
    [load],
  );

  return {
    ...state,
    pendingStep,
    generating,
    error,
    generate,
    dismiss,
    absorb,
    addWord,
    deleteWord,
  };
}
