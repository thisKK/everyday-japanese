import type { KnownItem, Step } from "@/lib/types";
import type { Universe, UniverseEdge, CoreMetrics } from "@/lib/universe";
export type { KnownItem, Step, Universe, UniverseEdge, CoreMetrics };

// A graph node = a KnownItem plus mutable simulation fields and a transient flag.
export interface GraphNode extends KnownItem {
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
  fx?: number | null;
  fy?: number | null;
  transient?: boolean; // a generated-but-not-yet-absorbed star
}

export interface GraphLink {
  source: number | GraphNode;
  target: number | GraphNode;
  highlight?: boolean; // a freshly discovered connection (gold)
}
