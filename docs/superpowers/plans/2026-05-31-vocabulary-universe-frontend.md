# Vocabulary Universe — Frontend Experience Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the two plain pages with a single immersive Vocabulary Universe — a drifting, clustered, connected galaxy of word-stars (ForceGraph2D) over a Three.js atmosphere, with Shadcn/Tailwind glass UI and Framer Motion choreography for the generate → discover → absorb loop.

**Architecture:** Three stacked, client-only layers on a single route (`/`): a Three.js `AtmosphereLayer` (back), a transparent `ForceGraph2D` `UniverseCanvas` (middle), and Shadcn/Tailwind DOM overlays (front: `LanguageCore`, `DiscoveryPanel`, `StarDetail`, search, add). A `useUniverse` hook owns data + actions against Plan 1's `/api/universe`, `/api/step`, `/api/absorb`, `/api/known`. A shared mutable `camera` store links graph pan/zoom to atmosphere parallax without React re-renders. Framer Motion animates panels, the word-count tick-up, and discovery/absorb feedback.

**Tech Stack:** Next.js 15 (App Router), React 19, Tailwind CSS v4, Shadcn UI, `react-force-graph-2d`, `three`, `framer-motion`, TypeScript.

**Prerequisites:**

- **Plan 1 must be complete** (`/api/universe` returns `{ nodes, edges, metrics }`).
- Read the spec: `docs/superpowers/specs/2026-05-31-vocabulary-universe-frontend-design.md` (§3 stack responsibilities, §4 layers, §9 components, §12 visual direction).

**Testing note:** This layer is **verified manually** (run `npm run dev`, observe in the browser) — consistent with the existing project convention that canvas/UI is not unit-tested. Each task ends with a concrete "run and observe" check, not an assertion.

---

## File Structure

| File                                      | Change | Responsibility                                                         |
| ----------------------------------------- | ------ | ---------------------------------------------------------------------- |
| `postcss.config.mjs`                      | Create | Tailwind v4 PostCSS plugin                                             |
| `app/globals.css`                         | Modify | Tailwind import + Deep Space theme tokens                              |
| `components.json`, `lib/utils.ts`         | Create | Shadcn config + `cn()` helper (via CLI)                                |
| `components/ui/*`                         | Create | Shadcn primitives (button, dialog, input, command, tooltip, sonner)    |
| `next.config.mjs`                         | Modify | `transpilePackages` for the force-graph package                        |
| `lib/universe/camera.ts`                  | Create | Shared mutable camera (graph → atmosphere parallax)                    |
| `lib/universe/categories.ts`              | Create | Category → color + ring-anchor angle                                   |
| `lib/universe/types.ts`                   | Create | Client DTO types (re-export of Plan 1 contracts via `import type`)     |
| `hooks/useUniverse.ts`                    | Create | Fetch universe; generate / absorb / add / delete; transient new-star   |
| `components/universe/AtmosphereLayer.tsx` | Create | Three.js starfield + nebula + parallax                                 |
| `components/universe/UniverseCanvas.tsx`  | Create | ForceGraph2D: node/link painting, cluster force, drift, camera publish |
| `components/universe/LanguageCore.tsx`    | Create | Central orb overlay with animated metrics                              |
| `components/universe/DiscoveryPanel.tsx`  | Create | Glass panel for a generated word + Absorb                              |
| `components/universe/StarDetail.tsx`      | Create | Clicked-star detail + delete                                           |
| `components/universe/SearchBar.tsx`       | Create | Search + focus a star; opens AddWordDialog                             |
| `components/universe/AddWordDialog.tsx`   | Create | Manually inject a root word                                            |
| `components/universe/UniverseApp.tsx`     | Create | Client composition root (wires hook + all layers)                      |
| `app/page.tsx`                            | Modify | Render `UniverseApp` (server shell, dynamic import)                    |
| `app/layout.tsx`                          | Modify | Dark theme, remove old nav, full-bleed body                            |
| `app/words/page.tsx`                      | Delete | Folded into the universe                                               |

**Client DTO contract (Task 4 — used everywhere after):**

```ts
// lib/universe/types.ts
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
```

> `import type` keeps this safe to import in client code — the server-only `better-sqlite3` module inside `lib/universe.ts` is never pulled in at runtime.

---

## Task 1: Install dependencies & configure Tailwind v4

**Files:**

- Create: `postcss.config.mjs`
- Modify: `app/globals.css`, `next.config.mjs`

- [ ] **Step 1: Install packages**

```bash
npm install react-force-graph-2d three framer-motion
npm install -D tailwindcss @tailwindcss/postcss postcss @types/three
```

- [ ] **Step 2: Create `postcss.config.mjs`**

```js
export default {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};
```

- [ ] **Step 3: Replace `app/globals.css` with the Tailwind import + Deep Space theme**

```css
@import "tailwindcss";

@theme {
  --color-space-900: #05060d;
  --color-space-800: #0a0e1f;
  --color-space-700: #12152b;
  --color-nebula: #1b2347;
  --color-star: #cdd6ff;
  --color-accent: #5b6cff;
  --color-discover: #ffd166;
  --font-jp: "Hiragino Kaku Gothic ProN", "Yu Gothic", system-ui, sans-serif;
}

* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  height: 100%;
  background: var(--color-space-900);
  color: var(--color-star);
  font-family: system-ui, sans-serif;
  overflow: hidden; /* the universe owns the viewport */
}

.glass {
  background: rgba(18, 21, 43, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.13);
  backdrop-filter: blur(14px);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.5);
}
```

- [ ] **Step 4: Add `transpilePackages` to `next.config.mjs`**

Open `next.config.mjs` and ensure the config includes (merge with whatever is already there):

```js
const nextConfig = {
  transpilePackages: ["react-force-graph-2d"],
};
export default nextConfig;
```

- [ ] **Step 5: Verify Tailwind compiles**

Temporarily add `<div className="text-discover">tw-ok</div>` to `app/page.tsx`, run `npm run dev`, load `localhost:3000`, confirm the text is gold (#ffd166), then remove the temporary div.
Expected: gold text renders → Tailwind v4 is wired.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json postcss.config.mjs app/globals.css next.config.mjs
git commit -m "build: add Tailwind v4, three, react-force-graph, framer-motion"
```

---

## Task 2: Initialize Shadcn UI & add primitives

**Files:**

- Create: `components.json`, `lib/utils.ts`, `components/ui/*`

- [ ] **Step 1: Initialize Shadcn**

```bash
npx shadcn@latest init -d
```

If prompted for the base color choose Slate; accept defaults otherwise. This creates `components.json` and `lib/utils.ts` (with `cn()`), and wires CSS variables into `app/globals.css`.

- [ ] **Step 2: Add the primitives we need**

```bash
npx shadcn@latest add button dialog input command tooltip sonner
```

This installs the components into `components/ui/` and their Radix/peer deps.

- [ ] **Step 3: Verify a primitive renders**

In `app/page.tsx`, temporarily import and render `<Button>Test</Button>` from `@/components/ui/button`, run `npm run dev`, confirm a styled button appears, then revert.
Expected: a Shadcn button renders without import errors.

- [ ] **Step 4: Commit**

```bash
git add components.json lib/utils.ts components/ui package.json package-lock.json app/globals.css
git commit -m "build: initialize Shadcn UI and add base primitives"
```

---

## Task 3: Shared camera store & category palette

**Files:**

- Create: `lib/universe/camera.ts`, `lib/universe/categories.ts`

- [ ] **Step 1: Create `lib/universe/camera.ts`**

```ts
// A tiny mutable store the graph writes (on pan/zoom) and the atmosphere reads
// each animation frame — no React state, so neither layer re-renders the other.
export interface CameraState {
  x: number;
  y: number;
  k: number;
}

export const camera: CameraState = { x: 0, y: 0, k: 1 };

export function setCamera(next: Partial<CameraState>): void {
  if (next.x !== undefined) camera.x = next.x;
  if (next.y !== undefined) camera.y = next.y;
  if (next.k !== undefined) camera.k = next.k;
}
```

- [ ] **Step 2: Create `lib/universe/categories.ts`**

```ts
// Stable color + ring placement per semantic category. Unknown categories get a
// deterministic hashed hue so new topics still look intentional.
const PALETTE: Record<string, string> = {
  food: "#ff9f5b",
  family: "#c084fc",
  travel: "#39d3ff",
  time: "#a3e635",
  weather: "#60a5fa",
  shopping: "#f472b6",
  feelings: "#ffd166",
  places: "#34d399",
  work: "#f87171",
  school: "#818cf8",
  body: "#fb7185",
  animals: "#4ade80",
  numbers: "#22d3ee",
  general: "#8b95c9",
};

const ORDER = Object.keys(PALETTE);

function hashHue(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return h;
}

export function categoryColor(category: string): string {
  return PALETTE[category] ?? `hsl(${hashHue(category)}, 70%, 68%)`;
}

/** A unit-circle anchor (angle) per category so clusters spread around the core. */
export function categoryAngle(
  category: string,
  allCategories: string[],
): number {
  const known = ORDER.indexOf(category);
  const list = allCategories.length ? allCategories : ORDER;
  const idx = known >= 0 ? known : list.indexOf(category);
  const n = Math.max(list.length, 1);
  return ((idx < 0 ? 0 : idx) / n) * Math.PI * 2;
}
```

- [ ] **Step 3: Verify type-check**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add lib/universe/camera.ts lib/universe/categories.ts
git commit -m "feat(universe-ui): camera store and category palette"
```

---

## Task 4: Client types & the `useUniverse` hook

**Files:**

- Create: `lib/universe/types.ts`, `hooks/useUniverse.ts`

- [ ] **Step 1: Create `lib/universe/types.ts`**

Use exactly the contract from the File Structure section above (the `GraphNode` / `GraphLink` block).

- [ ] **Step 2: Create `hooks/useUniverse.ts`**

```ts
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
```

- [ ] **Step 3: Verify type-check**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add lib/universe/types.ts hooks/useUniverse.ts
git commit -m "feat(universe-ui): client types and useUniverse data hook"
```

---

## Task 5: Three.js atmosphere layer

**Files:**

- Create: `components/universe/AtmosphereLayer.tsx`

- [ ] **Step 1: Implement the atmosphere**

```tsx
"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { camera as cam } from "@/lib/universe/camera";

export default function AtmosphereLayer() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      60,
      mount.clientWidth / mount.clientHeight,
      0.1,
      2000,
    );
    camera.position.z = 600;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    // Starfield: 2000 points across a deep volume.
    const starCount = 2000;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 2400;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 1600;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 1200;
    }
    const starGeom = new THREE.BufferGeometry();
    starGeom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xaeb8ff,
      size: 1.6,
      transparent: true,
      opacity: 0.9,
      sizeAttenuation: true,
    });
    const stars = new THREE.Points(starGeom, starMat);
    scene.add(stars);

    // Soft nebula sprites built from a radial-gradient canvas texture.
    const grad = document.createElement("canvas");
    grad.width = grad.height = 256;
    const gctx = grad.getContext("2d")!;
    const g = gctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(91,108,255,0.55)");
    g.addColorStop(1, "rgba(91,108,255,0)");
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, 256, 256);
    const nebTex = new THREE.CanvasTexture(grad);
    const nebMat = new THREE.SpriteMaterial({
      map: nebTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const nebulae: THREE.Sprite[] = [];
    const hues = [0x5b6cff, 0x7c5bff, 0x39d3ff];
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(nebMat.clone());
      (s.material as THREE.SpriteMaterial).color = new THREE.Color(hues[i]);
      s.position.set((i - 1) * 500, (i % 2 ? 1 : -1) * 250, -300);
      s.scale.set(900, 900, 1);
      scene.add(s);
      nebulae.push(s);
    }

    let raf = 0;
    const render = () => {
      // Parallax: nudge the camera toward the graph's pan, scaled down.
      camera.position.x += (-cam.x * 0.05 - camera.position.x) * 0.05;
      camera.position.y += (cam.y * 0.05 - camera.position.y) * 0.05;
      stars.rotation.y += 0.0004;
      stars.rotation.x += 0.0001;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(render);
    };
    render();

    const onResize = () => {
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      starGeom.dispose();
      starMat.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} className="fixed inset-0 -z-10" />;
}
```

- [ ] **Step 2: Run and observe**

Temporarily render `<AtmosphereLayer />` in `app/page.tsx` (dynamic import, `ssr:false`), `npm run dev`, load the page.
Expected: a dark field of slowly rotating stars with soft colored nebula glows. Revert the temporary edit after confirming.

- [ ] **Step 3: Commit**

```bash
git add components/universe/AtmosphereLayer.tsx
git commit -m "feat(universe-ui): Three.js starfield and nebula atmosphere"
```

---

## Task 6: The graph — UniverseCanvas (ForceGraph2D)

**Files:**

- Create: `components/universe/UniverseCanvas.tsx`

- [ ] **Step 1: Implement the canvas**

```tsx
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
  const fgRef = useRef<ForceGraphMethods>();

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
    fg.d3Force("charge")?.strength(-40);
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
      graphData={{ nodes, links }}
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
```

- [ ] **Step 2: Run and observe (temporary harness)**

Temporarily, in `app/page.tsx`, dynamic-import `UniverseCanvas` (`ssr:false`) and feed it a few hardcoded nodes/links with distinct categories, e.g. two `animals` and one `feelings` linked together. `npm run dev`.
Expected: glowing colored dots that drift and settle into category groupings; links draw between connected nodes; zooming in reveals Japanese labels; panning/zoom feels smooth. Revert the harness after confirming.

- [ ] **Step 3: Commit**

```bash
git add components/universe/UniverseCanvas.tsx
git commit -m "feat(universe-ui): ForceGraph2D canvas with cluster force and star painting"
```

---

## Task 7: Language Core overlay (animated metrics)

**Files:**

- Create: `components/universe/LanguageCore.tsx`

- [ ] **Step 1: Implement the core**

```tsx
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
```

- [ ] **Step 2: Run and observe**

Will be verified in Task 11 when composed. For now: `npx tsc --noEmit` passes.
Expected: no type errors.

- [ ] **Step 3: Commit**

```bash
git add components/universe/LanguageCore.tsx
git commit -m "feat(universe-ui): central language core with animated metrics"
```

---

## Task 8: Discovery panel + generate/absorb choreography

**Files:**

- Create: `components/universe/DiscoveryPanel.tsx`

- [ ] **Step 1: Implement the panel**

```tsx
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
```

- [ ] **Step 2: Run and observe**

Verified in Task 11 composition. For now: `npx tsc --noEmit` passes.

- [ ] **Step 3: Commit**

```bash
git add components/universe/DiscoveryPanel.tsx
git commit -m "feat(universe-ui): glass discovery panel with absorb action"
```

---

## Task 9: Star detail + delete

**Files:**

- Create: `components/universe/StarDetail.tsx`

- [ ] **Step 1: Implement**

```tsx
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
```

- [ ] **Step 2: Verify type-check**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add components/universe/StarDetail.tsx
git commit -m "feat(universe-ui): star detail panel with remove"
```

---

## Task 10: Search bar + Add word dialog

**Files:**

- Create: `components/universe/SearchBar.tsx`, `components/universe/AddWordDialog.tsx`

- [ ] **Step 1: Implement `AddWordDialog.tsx`**

```tsx
"use client";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface Props {
  onAdd: (input: {
    term: string;
    reading: string;
    meaning: string;
    category?: string;
  }) => Promise<boolean>;
}

export default function AddWordDialog({ onAdd }: Props) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    term: "",
    reading: "",
    meaning: "",
    category: "general",
  });

  async function submit() {
    if (!form.term || !form.reading || !form.meaning) return;
    const ok = await onAdd(form);
    if (ok) {
      setForm({ term: "", reading: "", meaning: "", category: "general" });
      setOpen(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="glass border-white/15 text-star">
          + Add word
        </Button>
      </DialogTrigger>
      <DialogContent className="glass border-white/15 text-star">
        <DialogHeader>
          <DialogTitle>Add a word to your universe</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Input
            placeholder="Term (e.g. 猫)"
            value={form.term}
            onChange={(e) => setForm({ ...form, term: e.target.value })}
          />
          <Input
            placeholder="Reading (e.g. neko)"
            value={form.reading}
            onChange={(e) => setForm({ ...form, reading: e.target.value })}
          />
          <Input
            placeholder="Meaning (e.g. cat)"
            value={form.meaning}
            onChange={(e) => setForm({ ...form, meaning: e.target.value })}
          />
          <Input
            placeholder="Category (e.g. animals)"
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          />
          <Button onClick={submit} className="w-full bg-accent text-white">
            Add to universe
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 2: Implement `SearchBar.tsx`**

```tsx
"use client";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import type { GraphNode } from "@/lib/universe/types";

interface Props {
  nodes: GraphNode[];
  onFocus: (id: number) => void;
}

export default function SearchBar({ nodes, onFocus }: Props) {
  const [q, setQ] = useState("");
  const matches = useMemo(() => {
    if (!q.trim()) return [];
    const t = q.trim().toLowerCase();
    return nodes
      .filter(
        (n) =>
          n.term.toLowerCase().includes(t) ||
          n.reading.toLowerCase().includes(t) ||
          n.meaning.toLowerCase().includes(t),
      )
      .slice(0, 6);
  }, [q, nodes]);

  return (
    <div className="relative w-[280px]">
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="🔍 Search your universe…"
        className="glass border-white/15 text-star placeholder:text-[#aab3d6]"
      />
      {matches.length > 0 && (
        <ul className="glass absolute mt-2 w-full overflow-hidden rounded-xl">
          {matches.map((m) => (
            <li key={m.id}>
              <button
                className="block w-full px-3 py-2 text-left text-sm hover:bg-white/10"
                onClick={() => {
                  onFocus(m.id);
                  setQ("");
                }}
              >
                <span className="font-jp">{m.term}</span>{" "}
                <span className="text-[#9aa6d6]">— {m.meaning}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Verify type-check**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add components/universe/SearchBar.tsx components/universe/AddWordDialog.tsx
git commit -m "feat(universe-ui): search and add-word dialog"
```

> Note: the ⌘K command palette (§9, optional) is intentionally deferred as YAGNI. Add it later with the already-installed `command` primitive if power-navigation is wanted.

---

## Task 11: Compose the app, swap the page, remove old screens

**Files:**

- Create: `components/universe/UniverseApp.tsx`
- Modify: `app/page.tsx`, `app/layout.tsx`
- Delete: `app/words/page.tsx`

- [ ] **Step 1: Implement `UniverseApp.tsx` (client composition root)**

```tsx
"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useUniverse } from "@/hooks/useUniverse";
import LanguageCore from "./LanguageCore";
import DiscoveryPanel from "./DiscoveryPanel";
import StarDetail from "./StarDetail";
import SearchBar from "./SearchBar";
import AddWordDialog from "./AddWordDialog";
import type { GraphNode } from "@/lib/universe/types";

const AtmosphereLayer = dynamic(() => import("./AtmosphereLayer"), {
  ssr: false,
});
const UniverseCanvas = dynamic(() => import("./UniverseCanvas"), {
  ssr: false,
});

export default function UniverseApp() {
  const u = useUniverse();
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [focusId, setFocusId] = useState<number | null>(null);

  return (
    <div className="fixed inset-0">
      <AtmosphereLayer />
      <div className="fixed inset-0 z-0">
        <UniverseCanvas
          nodes={u.nodes}
          links={u.links}
          focusId={focusId}
          onNodeClick={(n) => setSelected(n)}
        />
      </div>

      <LanguageCore metrics={u.metrics} />

      {/* top bar */}
      <div className="fixed left-4 right-4 top-4 z-20 flex items-center gap-3">
        <SearchBar nodes={u.nodes} onFocus={(id) => setFocusId(id)} />
        <div className="ml-auto">
          <AddWordDialog onAdd={u.addWord} />
        </div>
      </div>

      {/* generate */}
      <div className="fixed bottom-4 left-1/2 z-20 -translate-x-1/2">
        <Button
          onClick={u.generate}
          disabled={u.generating}
          className="rounded-xl bg-accent px-6 py-6 text-base font-bold text-white shadow-[0_8px_24px_rgba(91,108,255,0.5)]"
        >
          {u.generating ? "Discovering…" : "＋ Generate next word"}
        </Button>
        {u.error && (
          <p className="mt-2 text-center text-sm text-red-300">{u.error}</p>
        )}
      </div>

      <DiscoveryPanel
        step={u.pendingStep}
        onAbsorb={u.absorb}
        onDismiss={u.dismiss}
      />
      <StarDetail
        node={selected}
        onClose={() => setSelected(null)}
        onDelete={async (id) => {
          await u.deleteWord(id);
          setSelected(null);
        }}
      />
    </div>
  );
}
```

- [ ] **Step 2: Replace `app/page.tsx`**

```tsx
import UniverseApp from "@/components/universe/UniverseApp";

export default function Page() {
  return <UniverseApp />;
}
```

- [ ] **Step 3: Update `app/layout.tsx`** (dark, full-bleed, no nav)

```tsx
import "./globals.css";
import type { ReactNode } from "react";

export const metadata = { title: "Everyday Japanese — Universe" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>{children}</body>
    </html>
  );
}
```

- [ ] **Step 4: Delete the old Words page**

```bash
git rm app/words/page.tsx
```

- [ ] **Step 5: Run the full experience and observe**

Run: `npm run dev`, load `localhost:3000`. Verify the complete loop:

1. The universe loads: the 5 seeded words appear as glowing stars drifting around the central core; the core shows "5 WORDS KNOWN", phrases, "+N this week", and "N5 · 1% COVERAGE".
2. Click **Generate next word** → a gold transient star drifts in from the edge toward its cluster; if it has an anchor, a gold link lights up; the DiscoveryPanel slides in from the right with the word, reading, meaning, example, and explanation.
3. Click **Absorb into universe** → the panel slides out, the universe re-fetches, the new star settles in as a permanent colored node with its lineage link, and the core word count springs up by one.
4. Click **Later** on a fresh discovery → the transient star and gold link disappear; no word is added.
5. Click an existing star → StarDetail slides in from the left; **Remove** deletes it and its children become roots (links to it disappear).
6. Type in **Search** → matching stars list; clicking one centers and zooms the camera to it.
7. **Add word** dialog → adds a manual root star that appears in its category.
8. Resize the window narrow (mobile width) → layout still works; panels and buttons remain reachable.

Expected: all eight behaviors work; motion feels calm; Japanese text is crisp.

- [ ] **Step 6: Commit**

```bash
git add app/page.tsx app/layout.tsx components/universe/UniverseApp.tsx
git commit -m "feat(universe-ui): compose the Vocabulary Universe home and retire old pages"
```

---

## Task 12: Backfill existing data & final polish pass

**Files:** none (data + verification), optional small tweaks

- [ ] **Step 1: Backfill lineage edges for any pre-existing absorbed words**

If the local DB already has expansion words from before Plan 1, run the deterministic backfill once. Add a temporary throwaway script or use a node one-liner:

```bash
node -e "const {createDb}=require('./lib/db'); const {backfillEdges}=require('./lib/universe'); const db=createDb(process.env.DB_PATH||'data/app.db'); console.log('linked', backfillEdges(db,1));"
```

(If `lib` is TS-only and not transpiled for node, instead just generate+absorb a few new words through the UI — new words get lineage automatically; the backfill only matters for pre-Plan-1 data.)
Expected: prints the number of edges linked; reloading the universe shows those connections.

- [ ] **Step 2: Performance sanity at scale**

Generate and absorb ~15–20 words so multiple clusters form. Confirm drift stays smooth and labels declutter at low zoom.
Expected: smooth interaction; clusters visibly separate by color/topic.

- [ ] **Step 3: Full project verification**

Run: `npm test`
Expected: PASS (Plan 1 suites unaffected).

Run: `npx tsc --noEmit`
Expected: PASS.

Run: `npm run build`
Expected: production build succeeds (catches any SSR/dynamic-import issues with three / react-force-graph).

- [ ] **Step 4: Commit any polish tweaks**

```bash
git add -A
git commit -m "chore(universe-ui): polish and verify the universe build"
```

---

## Self-Review Notes (for the implementer)

- **Spec coverage:** §3 stack — Shadcn (Tasks 2, 8–11), Tailwind (Task 1), ForceGraph2D (Task 6), Three.js (Task 5), Framer Motion (Tasks 7, 8, 9); §4 layers — Task 11 composition; §9 components — Core (7), DiscoveryPanel (8), StarDetail (9), Search/Add (10), CommandPalette deferred (noted in Task 10); §9 discovery→absorb sequence — Tasks 4 (hook) + 6 (fly-in via transient node + cluster force) + 8 (panel) + 11 (wiring); §12 Deep Space visual — Tasks 1 (tokens), 5 (atmosphere), 6 (star painting).
- **Known integration risks to watch during execution (adjust, don't be surprised):**
  - `react-force-graph-2d` types: `ForceGraphMethods` generics and the `ref` cast may need `as never` / `@ts-expect-error` as shown; the `onZoom` payload and `d3Force` accessor names are stable but verify against the installed version's README.
  - If `npm run build` fails on `three`/force-graph ESM, confirm the dynamic `ssr:false` imports (Task 11) and `transpilePackages` (Task 1) are in place.
  - Shadcn v4 + Tailwind v4: `npx shadcn@latest init -d` writes its own CSS variables into `globals.css`; keep the `@theme` Deep Space tokens from Task 1 alongside them (merge, don't overwrite).
- **Type consistency:** `GraphNode`/`GraphLink` (Task 4) are the single node/link shape used by the hook (Task 4), canvas (Task 6), and panels (Tasks 8–9). `categoryColor`/`categoryAngle` (Task 3) are consumed by the canvas and StarDetail. `camera`/`setCamera` (Task 3) link Task 5 (read) and Task 6 (write).
- **DRY/YAGNI:** the command palette and AI re-categorization are deferred; manual verification replaces UI unit tests per project convention.

```

```
