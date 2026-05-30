import type { LanguagePack } from "./types";
import { ja } from "./ja";

const PACKS: Record<string, LanguagePack> = { ja };

export function getLanguagePack(code: string): LanguagePack {
  const pack = PACKS[code];
  if (!pack) throw new Error(`Unknown language pack: ${code}`);
  return pack;
}

export type { LanguagePack };
