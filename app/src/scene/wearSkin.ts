// Canvas wear maps + skin material patch (head/torso local projection — GLBs ship without UVs).
import * as THREE from "three";
import type { CutLocation } from "@llm-boxing-arena/engine";
import type { FaceZone, WearState } from "./wear";

const SIZE = 256;

/** Normalised face atlas coords (u right, v up) for each zone. */
const FACE_UV: Record<FaceZone, { u: number; v: number; r: number }> = {
  leftCheek: { u: 0.34, v: 0.42, r: 0.11 },
  rightCheek: { u: 0.66, v: 0.42, r: 0.11 },
  leftEye: { u: 0.38, v: 0.58, r: 0.08 },
  rightEye: { u: 0.62, v: 0.58, r: 0.08 },
  leftBrow: { u: 0.36, v: 0.68, r: 0.07 },
  rightBrow: { u: 0.64, v: 0.68, r: 0.07 },
  forehead: { u: 0.5, v: 0.78, r: 0.1 },
  nose: { u: 0.5, v: 0.5, r: 0.07 },
};

const CUT_UV: Record<CutLocation, { u: number; v: number }> = {
  "left eyebrow": { u: 0.34, v: 0.72 },
  "right eyebrow": { u: 0.66, v: 0.72 },
  forehead: { u: 0.5, v: 0.82 },
  nose: { u: 0.5, v: 0.52 },
};

const RIBS = { u: 0.5, v: 0.45, r: 0.22 };

function blob(ctx: CanvasRenderingContext2D, u: number, v: number, r: number, rgb: string, alpha: number) {
  const x = u * SIZE;
  const y = (1 - v) * SIZE;
  const rad = r * SIZE;
  const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(0.55, `rgba(${rgb},${alpha * 0.55})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, rad, 0, Math.PI * 2);
  ctx.fill();
}

function cutStreak(ctx: CanvasRenderingContext2D, u: number, v: number, amount: number) {
  const x = u * SIZE;
  const y = (1 - v) * SIZE;
  ctx.save();
  ctx.strokeStyle = `rgba(160,20,20,${0.45 + amount * 0.45})`;
  ctx.lineWidth = 1.5 + amount * 2.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 10);
  ctx.lineTo(x + 6, y + 14);
  ctx.stroke();
  ctx.fillStyle = `rgba(200,30,30,${0.35 + amount * 0.35})`;
  ctx.beginPath();
  ctx.ellipse(x + 5, y + 16, 3 + amount * 4, 6 + amount * 5, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export class WearCanvas {
  readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private lastKey = "";

  constructor() {
    this.canvas = typeof document !== "undefined" ? document.createElement("canvas") : (null as unknown as HTMLCanvasElement);
    this.canvas.width = SIZE;
    this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext("2d")!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.needsUpdate = true;
  }

  paint(wear: WearState) {
    const key = JSON.stringify(wear);
    if (key === this.lastKey) return;
    this.lastKey = key;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, SIZE, SIZE);
    if (wear.swelling > 0.02) blob(ctx, 0.38, 0.55, 0.14 + wear.swelling * 0.06, "90,70,120", 0.22 * wear.swelling);
    if (wear.swelling > 0.02) blob(ctx, 0.62, 0.55, 0.14 + wear.swelling * 0.06, "90,70,120", 0.22 * wear.swelling);
    for (const [zone, amount] of Object.entries(wear.bruise) as [FaceZone | "ribs", number][]) {
      if (!amount || amount < 0.01) continue;
      if (zone === "ribs") {
        blob(ctx, RIBS.u, RIBS.v, RIBS.r, "55,35,75", 0.35 * amount);
        continue;
      }
      const spot = FACE_UV[zone];
      blob(ctx, spot.u, spot.v, spot.r, "75,45,95", 0.55 * amount);
      blob(ctx, spot.u, spot.v, spot.r * 0.55, "120,95,55", 0.38 * amount);
    }
    for (const [loc, sev] of Object.entries(wear.cuts) as [CutLocation, number][]) {
      if (!sev || sev < 0.05) continue;
      const spot = CUT_UV[loc];
      cutStreak(ctx, spot.u, spot.v, sev);
    }
    this.texture.needsUpdate = true;
  }
}

const patched = new WeakSet<THREE.Material>();

/** Patch skin materials to blend wear in head- or torso-local projected UVs. */
export function patchWearMaterial(
  mat: THREE.MeshStandardMaterial,
  wearTex: THREE.CanvasTexture,
  space: "head" | "torso",
  inverseBoneMatrix: THREE.Matrix4,
) {
  if (patched.has(mat)) {
    const u = mat.userData.wearUniforms as { invBone: { value: THREE.Matrix4 }; wearTex: { value: THREE.CanvasTexture } };
    if (u) {
      u.invBone.value.copy(inverseBoneMatrix);
      u.wearTex.value = wearTex;
    }
    return;
  }
  patched.add(mat);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.wearTex = { value: wearTex };
    shader.uniforms.invWearBone = { value: inverseBoneMatrix.clone() };
    shader.uniforms.wearSpace = { value: space === "head" ? 0 : 1 };
    mat.userData.wearUniforms = shader.uniforms;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      `#include <common>
       varying vec3 vWearWorld;`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <worldpos_vertex>",
      `#include <worldpos_vertex>
       vWearWorld = worldPosition.xyz;`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <common>",
      `#include <common>
       varying vec3 vWearWorld;
       uniform sampler2D wearTex;
       uniform mat4 invWearBone;
       uniform float wearSpace;
       vec2 wearMapUv(vec3 local) {
         if (wearSpace < 0.5) {
           float u = local.x * 2.1 + 0.5;
           float v = local.z * 2.2 + 0.42;
           return vec2(u, v);
         }
         float u = local.x * 1.15 + 0.5;
         float v = local.y * 0.95 + 0.18;
         return vec2(u, v);
       }`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
       {
         vec3 local = (invWearBone * vec4(vWearWorld, 1.0)).xyz;
         if (wearSpace < 0.5 && local.z < 0.02) {
           // face marks only on the front of the head
         } else if (wearSpace > 0.5 && local.z < 0.04) {
           // torso marks only on the chest
         } else {
         vec2 wuv = wearMapUv(local);
         if (wuv.x > 0.02 && wuv.x < 0.98 && wuv.y > 0.02 && wuv.y < 0.98) {
           vec4 wsample = texture2D(wearTex, wuv);
           float w = max(wsample.r, max(wsample.g, wsample.b));
           diffuseColor.rgb = mix(diffuseColor.rgb, wsample.rgb, clamp(w * 1.25, 0.0, 1.0));
         }
         }
       }`,
    );
    mat.customProgramCacheKey = () => `wear-${space}`;
  };
  mat.needsUpdate = true;
}

export function paintWearToCanvas(wear: WearState, canvas: WearCanvas) {
  canvas.paint(wear);
}