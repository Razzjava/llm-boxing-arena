import type { CutLocation, Side } from "@llm-boxing-arena/engine";
import { vitalsAt, type Timeline } from "../playback/timeline";
import { INTRO_SECONDS } from "../playback/timeline";

export interface BruiseMark {
  id: string;
  target: "head" | "body";
  /** Local offset on head or abdomen (metres). */
  x: number;
  y: number;
  z: number;
  strength: number;
}

export interface CutMark {
  location: CutLocation;
  severity: number;
}

export interface WearState {
  bruises: BruiseMark[];
  cuts: CutMark[];
  swelling: number;
  fatigueDrop: number;
  postureSlump: number;
}

const CUT_LOCAL: Record<CutLocation, { x: number; y: number; z: number }> = {
  "left eyebrow": { x: -0.055, y: 0.08, z: 0.09 },
  "right eyebrow": { x: 0.055, y: 0.08, z: 0.09 },
  forehead: { x: 0, y: 0.12, z: 0.08 },
  nose: { x: 0, y: 0.02, z: 0.11 },
};

/** Cosmetic wear from the fight log up to fight-time T (deterministic for replay). */
export function wearAt(tl: Timeline, T: number, side: Side): WearState {
  const bruises: BruiseMark[] = [];
  let bruiseSeq = 0;
  const cuts = new Map<CutLocation, number>();
  let headHits = 0;
  let bodyHits = 0;

  for (const seg of tl.segments) {
    if (seg.start > T) break;
    const end = seg.start + seg.duration;
    if (seg.kind !== "exchange" && seg.kind !== "break") continue;
    const cap = Math.min(T, end);
    for (const { T: evT, e } of seg.kind === "exchange" ? seg.events : seg.events) {
      if (evT > cap) break;
      if (e.type === "land" && e.side !== side) {
        const strength = Math.min(1, e.damage / 18);
        const jitter = hash(evT, side, e.target) * 0.04 - 0.02;
        bruises.push({
          id: `b${bruiseSeq++}`,
          target: e.target,
          x: jitter,
          y: e.target === "head" ? 0.04 + jitter : -0.05,
          z: e.target === "head" ? 0.07 : 0.05,
          strength,
        });
        if (e.target === "head") headHits += e.damage;
        else bodyHits += e.damage;
      }
      if ((e.type === "cut-opened" || e.type === "cut-worsened") && e.side === side) {
        const sev = e.type === "cut-opened" ? 1 : e.severity;
        cuts.set(e.location, Math.max(cuts.get(e.location) ?? 0, sev));
      }
    }
  }

  const vit = vitalsAt(tl, T);
  const stamina = vit[side].stamina;
  const fatigueDrop = stamina >= 55 ? Math.max(0, (55 - stamina) / 55) * 0.15 : 0.15 + ((55 - stamina) / 55) * 0.55;
  const postureSlump = fatigueDrop * 0.95 + Math.max(0, (100 - vit[side].head) / 100) * 0.22;
  const swelling = Math.min(1, headHits / 160 + vit[side].cut * 0.14);

  return {
    bruises: mergeBruises(bruises),
    cuts: [...cuts.entries()].map(([location, severity]) => ({ location, severity })),
    swelling,
    fatigueDrop,
    postureSlump,
  };
}

export function robeVisible(tl: Timeline, T: number): boolean {
  return T < INTRO_SECONDS - 1.5;
}

function mergeBruises(list: BruiseMark[]): BruiseMark[] {
  const out: BruiseMark[] = [];
  for (const b of list) {
    const near = out.find((x) => x.target === b.target && Math.hypot(x.x - b.x, x.y - b.y) < 0.035);
    if (near) near.strength = Math.min(1, near.strength + b.strength * 0.55);
    else out.push({ ...b });
  }
  return out.slice(-28);
}

function hash(a: number, side: Side, target: string): number {
  const s = side === "a" ? 1.7 : 2.3;
  return ((Math.sin(a * 12.9898 + s * 78.233 + target.length * 0.17) * 43758.5453) % 1 + 1) % 1;
}

export function cutLocal(location: CutLocation) {
  return CUT_LOCAL[location];
}