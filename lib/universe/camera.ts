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
