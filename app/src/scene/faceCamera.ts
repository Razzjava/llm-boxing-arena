import * as THREE from "three";
import type { CharacterRig } from "./rig";

const TMP = new THREE.Vector3();
const FWD = new THREE.Vector3();

/** Face-centroid direction in head-local space (stable for both GLBs). */
export function calibrateHeadForwardLocal(rig: CharacterRig): THREE.Vector3 {
  const head = rig.bones.head;
  rig.root.updateMatrixWorld(true);
  head.updateWorldMatrix(true, false);
  const inv = new THREE.Matrix4().copy(head.matrixWorld).invert();
  const pts: THREE.Vector3[] = [];
  const v = new THREE.Vector3();
  for (const mesh of rig.skinMeshes) {
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    if (mat.name !== "Face") continue;
    const pos = mesh.geometry.attributes.position;
    if (!pos) continue;
    mesh.updateWorldMatrix(true, false);
    const toHead = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(toHead);
      if (v.y < -0.02) continue;
      pts.push(v.clone());
    }
  }
  if (pts.length < 8) return new THREE.Vector3(0, 0, 1);
  pts.sort((a, b) => b.z - a.z);
  const tip = pts.slice(0, Math.max(4, Math.floor(pts.length * 0.12)));
  const sum = new THREE.Vector3();
  for (const p of tip) sum.add(p);
  sum.divideScalar(tip.length);
  sum.y = 0;
  if (sum.lengthSq() < 1e-6) return new THREE.Vector3(0, 0, 1);
  return sum.normalize();
}

export function headForwardWorld(rig: CharacterRig, out = new THREE.Vector3()): THREE.Vector3 {
  rig.bones.head.updateWorldMatrix(true, false);
  const local = rig.headForwardLocal;
  return out.copy(local).transformDirection(rig.bones.head.matrixWorld).normalize();
}

/** Keep calibrated face forward pointing the same way as the body's facing. */
export function alignHeadForwardToBody(rig: CharacterRig) {
  rig.root.updateMatrixWorld(true);
  const bodyFwd = new THREE.Vector3(0, 0, 1).transformDirection(rig.root.matrixWorld);
  const faceFwd = headForwardWorld(rig, new THREE.Vector3());
  if (bodyFwd.dot(faceFwd) < 0) rig.headForwardLocal.multiplyScalar(-1);
}

export function headBackWorld(rig: CharacterRig, out = new THREE.Vector3()): THREE.Vector3 {
  return headForwardWorld(rig, out).multiplyScalar(-1);
}

export interface FaceCameraShot {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

/** Place the camera ~0.9 m in front of the eyes along the head forward axis. */
export function faceCameraShot(rig: CharacterRig, distance = 0.9): FaceCameraShot {
  alignHeadForwardToBody(rig);
  rig.bones.head.updateWorldMatrix(true, false);
  const eye = rig.world("head", new THREE.Vector3());
  eye.y += 0.04;
  let fwd = headForwardWorld(rig, FWD);
  let pos = eye.clone().add(fwd.multiplyScalar(distance));
  let check = validateFaceCamera(rig, pos, distance);
  if (!check.forwardNearerThanBack) {
    pos = eye.clone().add(fwd.multiplyScalar(-distance));
    check = validateFaceCamera(rig, pos, distance);
    if (check.forwardNearerThanBack) fwd.multiplyScalar(-1);
  }
  return { pos, look: eye };
}

export interface CameraFrameTest {
  forwardNearerThanBack: boolean;
  forwardInFrontOfCamera: boolean;
}

/**
 * Geometry check used in tests: the face forward point must be closer to the camera than the rear
 * of the head, and lie in front of the camera (not behind it).
 */
export function validateFaceCamera(rig: CharacterRig, camPos: THREE.Vector3, distance = 0.9): CameraFrameTest {
  const eye = rig.world("head", new THREE.Vector3());
  const fwd = headForwardWorld(rig, TMP);
  const forwardPt = eye.clone().add(fwd.multiplyScalar(0.12));
  const backPt = eye.clone().add(fwd.multiplyScalar(-0.12));
  const dFwd = camPos.distanceTo(forwardPt);
  const dBack = camPos.distanceTo(backPt);
  const viewDir = eye.clone().sub(camPos).normalize();
  return {
    forwardNearerThanBack: dFwd < dBack,
    forwardInFrontOfCamera: viewDir.dot(fwd) < -0.05,
  };
}

export function projectInFrame(
  rig: CharacterRig,
  cam: THREE.PerspectiveCamera,
  width: number,
  height: number,
): { forwardInside: boolean; ndc: { x: number; y: number } } {
  const eye = rig.world("head", new THREE.Vector3());
  const fwd = headForwardWorld(rig, TMP);
  const pt = eye.clone().add(fwd.multiplyScalar(0.1));
  pt.project(cam);
  const inside = pt.x >= -0.95 && pt.x <= 0.95 && pt.y >= -0.95 && pt.y <= 0.95 && pt.z < 1;
  return { forwardInside: inside, ndc: { x: pt.x, y: pt.y } };
}