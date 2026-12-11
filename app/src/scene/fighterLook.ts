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

const SHOWCASE_SKIN: Record<Side, BoxerLook["skin"]> = {
  a: "dark",
  b: "light",
};

export function resolvedLook(side: Side, build: BoxerBuild): BoxerLook {
  if (build.look) return build.look;
  return { ...defaultLook(side), skin: SHOWCASE_SKIN[side] };
}

export function characterLook(side: Side, build: BoxerBuild): Look {
  const kit = kitFor(side, build);
  const cosmetic = resolvedLook(side, build);
  return {
    skin: skinHex(cosmetic),
    cosmetic: { hair: cosmetic.hair, beard: cosmetic.beard },
    trunks: kit.trunks,
    gloves: kit.gloves,
    trim: kit.trim,
    boots: kit.boots,
    robePrimary: kit.robe,
    robeTrim: kit.trim,
    waistbandText: waistbandLabel(build),
    colors: { Hair: CORNER_COLORS[side].skin },
    ...bodyFor(build),
    ...(side === "b" ? { bare: true } : {}),
  };
}