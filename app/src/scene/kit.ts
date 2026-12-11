import type { BoxerBuild, Side } from "@llm-boxing-arena/engine";
import { INTRO_SECONDS, type Timeline } from "../playback/timeline";

export const CORNER_COLORS: Record<Side, { trunks: string; gloves: string; trim: string; skin: string; boots: string }> = {
  a: { trunks: "#b3121b", gloves: "#d4141f", trim: "#f5d76e", skin: "#c58c62", boots: "#1b1b1b" },
  b: { trunks: "#1746b8", gloves: "#1b5be0", trim: "#ffffff", skin: "#8d5a3b", boots: "#f2f2f2" },
};

export interface KitColors {
  trunks: string;
  gloves: string;
  trim: string;
  boots: string;
  robe: string;
}

/** Corner kit with a small style tint on the robe and waistband trim. */
export function kitFor(side: Side, build: BoxerBuild): KitColors {
  const base = CORNER_COLORS[side];
  const trimShift = build.style === "slugger" ? 0.08 : build.style === "out-boxer" ? -0.05 : 0;
  return {
    trunks: base.trunks,
    gloves: base.gloves,
    trim: shiftHex(base.trim, trimShift),
    boots: base.boots,
    robe: base.trunks,
  };
}

/** Walk-in robes come off shortly before the opening bell. */
export function robeVisible(_tl: Timeline, T: number): boolean {
  return T < INTRO_SECONDS - 1.5;
}

export function waistbandLabel(build: BoxerBuild): string {
  const raw = (build.nickname || build.name || "").trim();
  return raw.length > 18 ? `${raw.slice(0, 17)}…` : raw;
}

function shiftHex(hex: string, amount: number): string {
  const c = hexToRgb(hex);
  const k = 1 + amount;
  return rgbToHex(c.r * k, c.g * k, c.b * k);
}

function mixHex(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(A.r * (1 - t) + B.r * t, A.g * (1 - t) + B.g * t, A.b * (1 - t) + B.b * t);
}

function hexToRgb(hex: string) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((x) => x + x).join("") : h, 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

function rgbToHex(r: number, g: number, b: number) {
  const to = (x: number) => Math.max(0, Math.min(255, Math.round(x * 255))).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}