"use client";
import { useEffect, useMemo, useRef } from "react";
import ForceGraph2D, { type ForceGraphMethods } from "react-force-graph-2d";
import type { GraphLink, GraphNode } from "@/lib/universe/types";
import { categoryAngle, categoryColor } from "@/lib/universe/categories";
import { setCamera } from "@/lib/universe/camera";
import { cardSpin, cardLevel } from "@/lib/universe/card";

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
        const x = node.x ?? 0;
        const y = node.y ?? 0;
        const color = categoryColor(node.category);
        const k = Math.sqrt(scale);

        // soft glow, tinted by category (gold for not-yet-absorbed stars)
        ctx.beginPath();
        ctx.arc(x, y, (node.transient ? 16 : 11) / k, 0, Math.PI * 2);
        ctx.fillStyle = node.transient
          ? "rgba(255,209,102,0.25)"
          : hexToGlow(color);
        ctx.fill();

        const { face, widthFactor } = cardSpin(performance.now(), node.id);
        const level = cardLevel(scale, !!node.transient);
        drawCard(ctx, node, { x, y, k, face, widthFactor, level });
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

const JP_FONT = '"Hiragino Kaku Gothic ProN", system-ui, sans-serif';

interface CardCtx {
  x: number;
  y: number;
  k: number; // sqrt(scale) — keeps the card visually stable across zoom
  face: "front" | "back" | "edge";
  widthFactor: number;
  level: "chip" | "full";
}

// A sci-fi HUD card drawn in graph space. The full 360° flip is faked by
// horizontally squashing the card (and its text) by `widthFactor`; the edge-on
// sliver becomes a bright vertical glint.
function drawCard(
  ctx: CanvasRenderingContext2D,
  node: GraphNode,
  c: CardCtx,
): void {
  const accent = node.transient ? "#ffd166" : "#00e5ff";
  const full = c.level === "full";
  const W = (full ? 62 : 30) / c.k;
  const H = (full ? 86 : 30) / c.k;

  // edge-on: a single bright glint, no face
  if (c.face === "edge") {
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.4 / c.k;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - H / 2);
    ctx.lineTo(c.x, c.y + H / 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(Math.max(c.widthFactor, 0.001), 1); // squash to fake the turn
  ctx.textAlign = "center";

  // glass body
  roundRect(ctx, -W / 2, -H / 2, W, H, 6 / c.k);
  ctx.fillStyle = node.transient ? "rgba(28,24,10,0.82)" : "rgba(8,12,30,0.82)";
  ctx.fill();
  ctx.lineWidth = 1 / c.k;
  ctx.strokeStyle = node.transient
    ? "rgba(255,209,102,0.65)"
    : "rgba(0,229,255,0.6)";
  ctx.stroke();

  drawBrackets(ctx, W, H, c.k, accent);

  if (c.level === "chip") {
    ctx.fillStyle = node.transient ? "#fff7e0" : "#dffaff";
    ctx.textBaseline = "middle";
    ctx.font = `${16 / c.k}px ${JP_FONT}`;
    ctx.fillText(c.face === "front" ? node.term : node.reading, 0, 0);
    ctx.restore();
    return;
  }

  if (c.face === "front") {
    ctx.fillStyle = node.transient ? "#fff7e0" : "#dffaff";
    ctx.textBaseline = "middle";
    ctx.font = `${30 / c.k}px ${JP_FONT}`;
    ctx.fillText(node.term, 0, -H * 0.12);
    // divider
    ctx.strokeStyle = "rgba(180,235,255,0.3)";
    ctx.beginPath();
    ctx.moveTo(-W * 0.3, H * 0.08);
    ctx.lineTo(W * 0.3, H * 0.08);
    ctx.stroke();
    ctx.fillStyle = node.transient ? "#ffe9b0" : "#bfeeff";
    ctx.font = `${13 / c.k}px ${JP_FONT}`;
    ctx.fillText(node.reading, 0, H * 0.26);
  } else {
    ctx.fillStyle = node.transient ? "#ffe9b0" : "#cfeefe";
    ctx.textBaseline = "middle";
    ctx.font = `${14 / c.k}px ${JP_FONT}`;
    ctx.fillText(node.meaning, 0, 0);
  }

  ctx.restore();
}

// Four L-shaped corner brackets, the HUD signature.
function drawBrackets(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  k: number,
  color: string,
): void {
  const len = 9 / k;
  const m = 5 / k; // inset from the corner
  const l = -W / 2 + m;
  const r = W / 2 - m;
  const t = -H / 2 + m;
  const b = H / 2 - m;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4 / k;
  ctx.beginPath();
  // top-left
  ctx.moveTo(l, t + len);
  ctx.lineTo(l, t);
  ctx.lineTo(l + len, t);
  // top-right
  ctx.moveTo(r - len, t);
  ctx.lineTo(r, t);
  ctx.lineTo(r, t + len);
  // bottom-left
  ctx.moveTo(l, b - len);
  ctx.lineTo(l, b);
  ctx.lineTo(l + len, b);
  // bottom-right
  ctx.moveTo(r - len, b);
  ctx.lineTo(r, b);
  ctx.lineTo(r, b - len);
  ctx.stroke();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
