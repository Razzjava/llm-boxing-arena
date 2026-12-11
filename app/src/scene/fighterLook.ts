import {
  defaultLook,
  skinHex,
  type BoxerBuild,
  type BoxerLook,
  type Side,
} from "@llm-boxing-arena/engine";
import { bodyFor } from "./bodyShape";
import { CORNER_COLORS, kitFor, waistbandLabel } from "./kit";
import type { Look } from "./rig";

const HAIR_HEX: Record<string, string> = {
  bald: "#2b2118",
  buzz: "#1f1812",
  short: "#2b2118",
  medium: "#3a2a1c",
  long: "#5c4636",
};

/** Visual-only demo presets when the log has no look (does not change the engine build). */
const SHOWCASE_LOOK: Record<Side, BoxerLook> = {
  a: { skin: "dark", hair: "long", beard: true },
  b: { skin: "light", hair: "buzz", beard: false },
};

export function resolvedLook(side: Side, build: BoxerBuild): BoxerLook {
  return build.look ?? SHOWCASE_LOOK[side] ?? defaultLook(side);
}

export function characterLook(side: Side, build: BoxerBuild): Look {
  const kit = kitFor(side, build);
  const cosmetic = resolvedLook(side, build);
  const cornerSkin = CORNER_COLORS[side].skin;
  return {
    skin: skinHex(cosmetic),
    trunks: kit.trunks,
    gloves: kit.gloves,
    trim: kit.trim,
    boots: kit.boots,
    robePrimary: kit.robe,
    robeTrim: kit.trim,
    waistbandText: waistbandLabel(build),
    hairStyle: cosmetic.hair,
    beard: cosmetic.beard,
    colors: { Hair: HAIR_HEX[cosmetic.hair] ?? cornerSkin },
    ...bodyFor(build),
    ...(side === "b" ? { bare: true } : {}),
  };
}