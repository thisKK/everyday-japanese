"use client";
import { useEffect, useMemo, useRef } from "react";
import ForceGraph2D, { type ForceGraphMethods } from "react-force-graph-2d";
import type { GraphLink, GraphNode } from "@/lib/universe/types";
import { categoryAngle, categoryColor } from "@/lib/universe/categories";
import { setCamera } from "@/lib/universe/camera";

interface Props {
  nodes: GraphNode[];
  links: GraphLink[];
  onNodeClick: (node: GraphNode) => void;
  focusId: number | null; // a node to center on (search/result)
}

export default function UniverseCanvas({
  nodes,
  links,
  onNodeClick,
  focusId,
}: Props) {
  const fgRef = useRef<ForceGraphMethods | undefined>(undefined);

  const categories = useMemo(
    () => Array.from(new Set(nodes.map((n) => n.category))).sort(),
    [nodes],
  );

  // Cluster force: pull each node toward its category's ring anchor.
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg) return;
    const RADIUS = 260;
    const clusterForce = (alpha: number) => {
      for (const n of nodes) {
        const ang = categoryAngle(n.category, categories);
        const tx = Math.cos(ang) * RADIUS;
        const ty = Math.sin(ang) * RADIUS;
        if (n.x === undefined || n.y === undefined) continue;
        n.vx = (n.vx ?? 0) + (tx - n.x) * 0.02 * alpha;
        n.vy = (n.vy ?? 0) + (ty - n.y) * 0.02 * alpha;
      }
    };
    fg.d3Force("cluster", clusterForce as never);
    (
      fg.d3Force("charge") as { strength?: (s: number) => void } | undefined
    )?.strength?.(-40);
    // keep the simulation gently warm so the universe is alive at rest
    fg.d3ReheatSimulation();
  }, [nodes, categories]);

  // Center on a focused node when search selects one.
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg || focusId == null) return;
    const node = nodes.find((n) => n.id === focusId);
    if (node && node.x !== undefined && node.y !== undefined) {
      fg.centerAt(node.x, node.y, 800);
      fg.zoom(3, 800);
    }
  }, [focusId, nodes]);

  return (
    <ForceGraph2D
      ref={fgRef as never}
      graphData={{ nodes, links } as never}
      backgroundColor="rgba(0,0,0,0)"
      nodeRelSize={5}
      cooldownTime={Infinity}
      d3VelocityDecay={0.6}
      enableNodeDrag={false}
      onZoom={(t: { k: number; x: number; y: number }) =>
        setCamera({ k: t.k, x: t.x, y: t.y })
      }
      onNodeClick={(n: object) => onNodeClick(n as GraphNode)}
      linkColor={(l: object) =>
        (l as GraphLink).highlight
          ? "rgba(255,209,102,0.9)"
          : "rgba(120,135,255,0.28)"
      }
      linkWidth={(l: object) => ((l as GraphLink).highlight ? 1.6 : 0.6)}
      nodeCanvasObject={(
        n: object,
        ctx: CanvasRenderingContext2D,
        scale: number,
      ) => {
        const node = n as GraphNode;
        const color = categoryColor(node.category);
        const r = (node.transient ? 6 : 4) / Math.sqrt(scale);
        // glow
        ctx.beginPath();
        ctx.arc(node.x ?? 0, node.y ?? 0, r * 2.6, 0, Math.PI * 2);
        ctx.fillStyle = node.transient
          ? "rgba(255,209,102,0.25)"
          : hexToGlow(color);
        ctx.fill();
        // core
        ctx.beginPath();
        ctx.arc(node.x ?? 0, node.y ?? 0, r, 0, Math.PI * 2);
        ctx.fillStyle = node.transient ? "#ffffff" : color;
        ctx.fill();
        // label (only when zoomed in enough, to avoid clutter)
        if (scale > 1.2 || node.transient) {
          const fontSize = 12 / scale;
          ctx.font = `${fontSize}px "Hiragino Kaku Gothic ProN", system-ui, sans-serif`;
          ctx.fillStyle = node.transient ? "#fff" : "#cdd6ff";
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.fillText(node.term, node.x ?? 0, (node.y ?? 0) + r + 2 / scale);
        }
      }}
    />
  );
}

function hexToGlow(hex: string): string {
  // accepts #rrggbb; falls back to a soft accent glow for hsl()/unknown
  if (!hex.startsWith("#") || hex.length !== 7) return "rgba(91,108,255,0.22)";
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},0.22)`;
}
