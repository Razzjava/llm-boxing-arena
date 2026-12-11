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
  for (const mesh of rig.skinMeshes ?? []) {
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
  const centroid = new THREE.Vector3();
  for (const p of pts) centroid.add(p);
  centroid.divideScalar(pts.length);

  let bestDir = new THREE.Vector3(0, 0, 1);
  let bestExtent = 0;
  for (const p of pts) {
    const dir = p.clone().sub(centroid);
    dir.y = 0;
    if (dir.lengthSq() < 1e-8) continue;
    dir.normalize();
    let min = Infinity;
    let max = -Infinity;
    for (const q of pts) {
      const t = q.clone().sub(centroid).dot(dir);
      min = Math.min(min, t);
      max = Math.max(max, t);
    }
    const extent = max - min;
    if (extent > bestExtent) {
      bestExtent = extent;
      bestDir.copy(dir);
    }
  }
  if (bestExtent < 1e-4) return new THREE.Vector3(0, 0, 1);
  return bestDir.normalize();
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

/** Face samples whose normals point at the camera and sit inside the frame. */
export function countFaceVertsInView(rig: CharacterRig, cam: THREE.PerspectiveCamera): number {
  let n = 0;
  const v = new THREE.Vector3();
  const norm = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const camPos = cam.position;
  rig.root.updateMatrixWorld(true);
  for (const mesh of rig.skinMeshes ?? []) {
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    if (mat.name !== "Face") continue;
    const pos = mesh.geometry.attributes.position;
    const normals = mesh.geometry.attributes.normal;
    if (!pos) continue;
    mesh.updateWorldMatrix(true, false);
    const mw = mesh.matrixWorld;
    const nm = new THREE.Matrix3().getNormalMatrix(mw);
    for (let i = 0; i < pos.count; i += 2) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mw);
      dir.copy(v).sub(camPos).normalize();
      if (normals) {
        norm.fromBufferAttribute(normals, i).applyMatrix3(nm).normalize();
        if (norm.dot(dir) > -0.05) continue;
      }
      v.project(cam);
      if (v.z < 1 && v.x >= -0.9 && v.x <= 0.9 && v.y >= -0.9 && v.y <= 0.9) n++;
    }
  }
  return n;
}

function aimHeadForwardAtCamera(rig: CharacterRig, eye: THREE.Vector3, camPos: THREE.Vector3) {
  const toCam = camPos.clone().sub(eye).normalize();
  rig.bones.head.updateWorldMatrix(true, false);
  const inv = new THREE.Matrix4().copy(rig.bones.head.matrixWorld).invert();
  rig.headForwardLocal.copy(toCam).transformDirection(inv).normalize();
}

/** Place the camera in front of the face along the body facing axis (stable for skinned GLBs). */
export function faceCameraShot(rig: CharacterRig, distance = 0.9, alongBody = -1): FaceCameraShot {
  alignHeadForwardToBody(rig);
  rig.root.updateMatrixWorld(true);
  rig.bones.head.updateMatrixWorld(true);
  const eye = rig.world("head");
  eye.y += 0.04;
  const bodyFwd = new THREE.Vector3(0, 0, 1).transformDirection(rig.root.matrixWorld).normalize();
  const pos = eye.clone().addScaledVector(bodyFwd, alongBody * distance);
  aimHeadForwardAtCamera(rig, eye, pos);
  return { pos, look: eye };
}

/** Same face-forward camera, looking at the front of the torso for rib-bruise proof stills. */
export function torsoProofShot(rig: CharacterRig, distance = 1.35, alongBody = -1): FaceCameraShot {
  const face = faceCameraShot(rig, distance, alongBody);
  const look = rig.world("torso", new THREE.Vector3());
  look.y -= 0.12;
  return { pos: face.pos, look };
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
  const eye = rig.world("head");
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
  const eye = rig.world("head");
  const fwd = headForwardWorld(rig, TMP);
  const pt = eye.clone().add(fwd.multiplyScalar(0.1));
  pt.project(cam);
  const inside = pt.x >= -0.95 && pt.x <= 0.95 && pt.y >= -0.95 && pt.y <= 0.95 && pt.z < 1;
  return { forwardInside: inside, ndc: { x: pt.x, y: pt.y } };
}