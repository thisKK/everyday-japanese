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
