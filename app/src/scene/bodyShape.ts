import type { BoxerBuild } from "@llm-boxing-arena/engine";
import { BASE_SCALE } from "./rig";

const SCALE_MIN = BASE_SCALE * 0.93;
const SCALE_MAX = BASE_SCALE * 1.05;
const BULK_MIN = 0.88;
const BULK_MAX = 1.12;

/** Stats + style frame scale. Cosmetic only; kept within IK/separation limits. */
export function bodyFor(build: BoxerBuild): { scale: number; bulk: number } {
  const s = build.stats;
  let scale = BASE_SCALE * (0.97 + (s.chin + s.power - 10) * 0.006);
  let bulk = 0.94 + (s.power - 5) * 0.025 + (s.stamina - 5) * 0.008;

  switch (build.style) {
    case "slugger":
      bulk += 0.055;
      scale *= 0.985;
      break;
    case "out-boxer":
      bulk -= 0.045;
      scale *= 1.022;
      break;
    case "swarmer":
      bulk += 0.015;
      scale *= 0.998;
      break;
    case "counter-puncher":
      bulk -= 0.01;
      scale *= 1.008;
      break;
  }

  return {
    scale: clamp(scale, SCALE_MIN, SCALE_MAX),
    bulk: clamp(bulk, BULK_MIN, BULK_MAX),
  };
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}