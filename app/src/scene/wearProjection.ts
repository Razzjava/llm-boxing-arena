import * as THREE from "three";
import type { CharacterRig } from "./rig";

/** World-space frame for mapping wear texture onto the head or torso. */
export interface WearFrame {
  readonly origin: THREE.Vector3;
  readonly right: THREE.Vector3;
  readonly up: THREE.Vector3;
  readonly forward: THREE.Vector3;
  readonly halfW: number;
  readonly halfH: number;
}

const tmp = new THREE.Vector3();
const tmpR = new THREE.Vector3();
const tmpU = new THREE.Vector3();
const tmpF = new THREE.Vector3();

function boneAxes(bone: THREE.Bone, outR: THREE.Vector3, outU: THREE.Vector3, outF: THREE.Vector3) {
  bone.updateWorldMatrix(true, false);
  const e = bone.matrixWorld.elements;
  outR.set(e[0], e[1], e[2]).normalize();
  outU.set(e[4], e[5], e[6]).normalize();
  outF.set(e[8], e[9], e[10]).normalize();
}

export function headWearFrame(rig: CharacterRig): WearFrame {
  const head = rig.bones.head;
  boneAxes(head, tmpR, tmpU, tmpF);
  const forward = rig.headForwardLocal.clone().transformDirection(head.matrixWorld).normalize();
  if (tmpF.dot(forward) < 0) tmpF.multiplyScalar(-1);
  const origin = head.getWorldPosition(new THREE.Vector3());
  origin.addScaledVector(forward, 0.06);
  return { origin, right: tmpR.clone(), up: tmpU.clone(), forward, halfW: 0.105, halfH: 0.135 };
}

export function torsoWearFrame(rig: CharacterRig): WearFrame {
  const torso = rig.bones.torso;
  boneAxes(torso, tmpR, tmpU, tmpF);
  rig.bones.head.updateWorldMatrix(true, false);
  const forward = rig.headForwardLocal.clone().transformDirection(rig.bones.head.matrixWorld).normalize();
  if (tmpF.dot(forward) < 0) tmpF.multiplyScalar(-1);
  const origin = torso.getWorldPosition(new THREE.Vector3());
  origin.addScaledVector(forward, 0.05);
  return { origin, right: tmpR.clone(), up: tmpU.clone(), forward, halfW: 0.2, halfH: 0.22 };
}