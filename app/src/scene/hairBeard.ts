import * as THREE from "three";
import type { BoxerLook, HairStyle } from "@llm-boxing-arena/engine";

const HAIR_COLOR = "#120d0a";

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
  const m = new THREE.MeshStandardMaterial({ color: HAIR_COLOR, roughness: 0.88, metalness: 0 });
  m.emissive = new THREE.Color("#1a1410");
  m.emissiveIntensity = 0.34;
  return m;
}

export function attachHairBeard(
  head: THREE.Bone,
  look: Pick<BoxerLook, "hair" | "beard">,
  fit: HeadFit,
): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const mat = hairMaterial();
  const shell = fit.radius * 0.98;
  const topY = fit.height * 0.48;
  const scalpZ = fit.forward * 0.04;

  const add = (mesh: THREE.Mesh) => {
    mesh.castShadow = true;
    head.add(mesh);
    out.push(mesh);
  };

  if (look.hair !== "bald") {
    if (look.hair === "buzz") {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(shell * 0.82, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.22),
        mat,
      );
      cap.position.set(0, topY * 0.9, scalpZ);
      cap.scale.set(0.96, 0.42, 0.88);
      add(cap);
    } else if (look.hair === "short") {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(shell * 0.98, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), mat);
      cap.position.set(0, topY * 0.72, scalpZ * 0.6);
      cap.scale.set(1, 0.62, 0.95);
      add(cap);
    } else if (look.hair === "medium" || look.hair === "long") {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(shell * 1.02, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), mat);
      cap.position.set(0, topY * 0.7, scalpZ * 0.55);
      cap.scale.set(1, 0.72, 0.98);
      add(cap);
      const hang = new THREE.Mesh(new THREE.BoxGeometry(shell * 1.35, look.hair === "long" ? 0.22 : 0.12, 0.08), mat);
      hang.position.set(0, topY * 0.38, scalpZ + shell * 0.12);
      add(hang);
    }
  }

  if (look.beard) {
    const chin = new THREE.Mesh(
      new THREE.SphereGeometry(shell * 0.28, 12, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.26),
      mat,
    );
    chin.position.set(0, topY * 0.22, scalpZ + shell * 0.42);
    chin.scale.set(1.12, 0.42, 0.78);
    add(chin);
    for (const sx of [-1, 1] as const) {
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(shell * 0.11, shell * 0.09, shell * 0.14), mat);
      jaw.position.set(sx * shell * 0.3, topY * 0.16, scalpZ + shell * 0.4);
      jaw.rotation.set(0.12, sx * 0.22, sx * -0.08);
      add(jaw);
    }
  }

  return out;
}

export function defaultHairForStyle(style: HairStyle): HairStyle {
  return style;
}