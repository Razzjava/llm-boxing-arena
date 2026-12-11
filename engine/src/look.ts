// Optional cosmetic look on a boxer pick. Never rejects a build; invalid fields fall back per corner.
import type { Side } from "./types.js";

export const SKIN_TONES = ["light", "medium-light", "medium", "medium-dark", "dark"] as const;
export type SkinTone = (typeof SKIN_TONES)[number];

export const HAIR_STYLES = ["bald", "buzz", "short", "medium", "long"] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];

export interface BoxerLook {
  skin: SkinTone;
  hair: HairStyle;
  beard: boolean;
}

/** Hex skin colours from a fixed palette (visual layer only). */
export const SKIN_HEX: Record<SkinTone, string> = {
  light: "#f0c8a8",
  "medium-light": "#d9a982",
  medium: "#c58c62",
  "medium-dark": "#8d5a3b",
  dark: "#5c3d2e",
};

const CORNER_DEFAULT: Record<Side, BoxerLook> = {
  a: { skin: "medium", hair: "short", beard: false },
  b: { skin: "medium-dark", hair: "buzz", beard: false },
};

export function defaultLook(side: Side): BoxerLook {
  return { ...CORNER_DEFAULT[side] };
}

export function skinHex(look: BoxerLook): string {
  return SKIN_HEX[look.skin];
}

/** Parse optional `look` from a raw boxer pick. Missing or invalid pieces use corner defaults. */
export function parseLook(raw: unknown, side: Side): BoxerLook {
  const base = defaultLook(side);
  if (!isObject(raw)) return base;
  const skin = typeof raw.skin === "string" && (SKIN_TONES as readonly string[]).includes(raw.skin) ? (raw.skin as SkinTone) : base.skin;
  const hair = typeof raw.hair === "string" && (HAIR_STYLES as readonly string[]).includes(raw.hair) ? (raw.hair as HairStyle) : base.hair;
  const beard = typeof raw.beard === "boolean" ? raw.beard : base.beard;
  return { skin, hair, beard };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}