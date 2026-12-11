import type { Side } from "@llm-boxing-arena/engine";
import { CharacterRig, type CharacterRig as CharacterRigT } from "./rig";
import { CANVAS_Y } from "./choreo";

export interface ProofMode {
  solo: Side | null;
  idle: boolean;
}

export const IDLE_PROOF: ProofMode = { solo: null, idle: false };

export function poseIdle(rig: CharacterRigT, T: number) {
  const d = rig.clipDuration("Idle");
  const t = ((T % d) + d) % d;
  rig.pose({ Idle: { time: t, weight: 1 } });
  rig.root.updateMatrixWorld(true);
}

export function placeProofSolo(rig: CharacterRigT, yaw = 0) {
  rig.root.position.set(0, CANVAS_Y, 0);
  rig.root.rotation.set(0, yaw, 0);
  rig.tilt.position.y = CharacterRig.PIVOT;
  rig.tilt.rotation.set(0, 0, 0);
}

/** boxer.glb (red) idle bind faces −Z at π; boxer-b.glb at 0. */
export function proofYawForSide(side: Side): number {
  return side === "a" ? Math.PI : 0;
}

/** Distance along body +Z for the proof face camera (−1 = in front of the gloves). */
export function proofCameraBodySign(_side: Side): number {
  return 1;
}