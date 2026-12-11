import * as THREE from "three";
import type { BoxerLook, HairStyle } from "@llm-boxing-arena/engine";

const HAIR_COLOR = "#1e1510";

export interface HeadFit {
  radius: number;
  height: number;
  forward: number;
}

/** Measure skinned head bounds in head-bone local space. */
export function measureHeadFit(headBone: THREE.Bone, skinMeshes: THREE.SkinnedMesh[]): HeadFit {
  const inv = new THREE.Matrix4().copy(headBone.matrixWorld).invert();
  const box = new THREE.Box3();
  const tmp = new THREE.Vector3();
  for (const mesh of skinMeshes) {
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    if (mat.name !== "Face") continue;
    const pos = mesh.geometry.attributes.position;
    if (!pos) continue;
    mesh.updateWorldMatrix(true, false);
    const m = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      tmp.fromBufferAttribute(pos, i);
      tmp.applyMatrix4(m);
      if (tmp.y < 0.02) continue;
      box.expandByPoint(tmp);
    }
  }
  if (box.isEmpty()) return { radius: 0.13, height: 0.12, forward: 0.1 };
  const size = box.getSize(new THREE.Vector3());
  return {
    radius: Math.max(size.x, size.z) * 0.52,
    height: size.y,
    forward: Math.max(0.06, size.z * 0.18),
  };
}

function hairMaterial() {
  return new THREE.MeshStandardMaterial({ color: HAIR_COLOR, roughness: 0.92, metalness: 0 });
}

export function attachHairBeard(
  head: THREE.Bone,
  look: Pick<BoxerLook, "hair" | "beard">,
  fit: HeadFit,
): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const mat = hairMaterial();
  const shell = fit.radius * 1.04;
  const topY = fit.height * 0.42;

  const add = (mesh: THREE.Mesh) => {
    mesh.castShadow = true;
    head.add(mesh);
    out.push(mesh);
  };

  const zOff = fit.forward * 0.2 + shell * 0.15;
  if (look.hair !== "bald") {
    if (look.hair === "buzz") {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(shell * 0.92, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), mat);
      cap.position.set(0, topY * 0.55, zOff);
      add(cap);
    } else if (look.hair === "short") {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(shell * 1.02, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mat);
      cap.position.set(0, topY * 0.62, zOff);
      cap.scale.set(1, 0.88, 1.05);
      add(cap);
    } else if (look.hair === "medium" || look.hair === "long") {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(shell * 1.05, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), mat);
      cap.position.set(0, topY * 0.65, zOff);
      cap.scale.set(1.02, 0.95, 1.08);
      add(cap);
      const hang = new THREE.Mesh(new THREE.BoxGeometry(shell * 1.5, look.hair === "long" ? 0.22 : 0.12, 0.08), mat);
      hang.position.set(0, topY * 0.2, zOff + shell * 0.2);
      add(hang);
    }
  }

  if (look.beard) {
    const beard = new THREE.Mesh(new THREE.BoxGeometry(shell * 1.1, shell * 0.55, shell * 0.55), mat);
    beard.position.set(0, -fit.height * 0.08, zOff + shell * 0.05);
    beard.scale.set(1, 0.75, 0.85);
    add(beard);
  }

  return out;
}

export function defaultHairForStyle(style: HairStyle): HairStyle {
  return style;
}