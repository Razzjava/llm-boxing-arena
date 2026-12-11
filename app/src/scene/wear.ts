// Pure fight-log wear for skin overlays. Visual only — never touches the engine.
import type { CutLocation, FightEvent, HeadOrBody, Punch, Side } from "@llm-boxing-arena/engine";
import type { Timeline } from "../playback/timeline";

export type FaceZone =
  | "leftCheek"
  | "rightCheek"
  | "leftEye"
  | "rightEye"
  | "leftBrow"
  | "rightBrow"
  | "forehead"
  | "nose";

export interface WearState {
  bruise: Partial<Record<FaceZone | "ribs", number>>;
  swelling: number;
  cuts: Partial<Record<CutLocation, number>>;
}

const ZERO: WearState = { bruise: {}, swelling: 0, cuts: {} };

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function addBruise(w: WearState, zone: FaceZone | "ribs", amount: number) {
  const k = zone as keyof WearState["bruise"];
  w.bruise[k] = clamp01((w.bruise[k] ?? 0) + amount);
}

function punchBruise(punch: Punch, target: HeadOrBody, damage: number, w: WearState) {
  const a = damage * 0.055;
  if (target === "body") {
    addBruise(w, "ribs", a * 1.35);
    return;
  }
  switch (punch) {
    case "jab":
    case "cross":
      addBruise(w, "nose", a * 1.1);
      addBruise(w, "leftCheek", a * 0.35);
      addBruise(w, "rightCheek", a * 0.35);
      break;
    case "hook":
      addBruise(w, "leftCheek", a * 1.05);
      addBruise(w, "rightCheek", a * 1.05);
      addBruise(w, "leftEye", a * 0.55);
      addBruise(w, "rightEye", a * 0.55);
      break;
    case "uppercut":
      addBruise(w, "leftBrow", a * 0.9);
      addBruise(w, "rightBrow", a * 0.9);
      addBruise(w, "nose", a * 0.5);
      break;
    case "body":
      addBruise(w, "ribs", a * 1.2);
      break;
    default:
      addBruise(w, "forehead", a * 0.6);
  }
}

function applyEvent(w: WearState, e: FightEvent) {
  if (e.type === "hurt") w.swelling = clamp01(w.swelling + 0.18);
  if (e.type === "cut-opened") w.cuts[e.location] = Math.max(w.cuts[e.location] ?? 0, 1);
  if (e.type === "cut-worsened") w.cuts[e.location] = Math.max(w.cuts[e.location] ?? 0, e.severity / 5);
  if (e.type === "cut-treated" && w.cuts[e.location] !== undefined) {
    w.cuts[e.location] = clamp01(e.severity / 5);
  }
}

function applyTimed(w: WearState, side: Side, e: FightEvent) {
  if (e.type === "land") {
    const victim: Side = e.side === "a" ? "b" : "a";
    if (victim === side) punchBruise(e.punch, e.target, e.damage, w);
    return;
  }
  if ("side" in e && e.side !== side) return;
  if (e.type === "head-clash" || e.type === "round-end" || e.type === "round-scored") return;
  applyEvent(w, e);
}

/** Wear intensity snapshot at global fight time `T` (uses the playback timeline for event times). */
export function wearAt(tl: Timeline, side: Side, T: number): WearState {
  const w: WearState = { bruise: {}, swelling: 0, cuts: {} };
  for (const seg of tl.segments) {
    if (seg.start > T) break;
    const events = seg.kind === "exchange" || seg.kind === "break" ? seg.events : [];
    for (const { T: t, e } of events) {
      if (t > T) break;
      applyTimed(w, side, e);
    }
  }
  const headBruise = Object.entries(w.bruise)
    .filter(([k]) => k !== "ribs")
    .reduce((s, [, v]) => s + (v ?? 0), 0);
  w.swelling = clamp01(w.swelling + headBruise * 0.22);
  return w;
}

export const EMPTY_WEAR = ZERO;

export function wearIntensity(w: WearState): number {
  let t = w.swelling;
  for (const v of Object.values(w.bruise)) t += v ?? 0;
  for (const v of Object.values(w.cuts)) t += v ?? 0;
  return t;
}