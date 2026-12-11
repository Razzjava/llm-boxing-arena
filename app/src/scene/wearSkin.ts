// Canvas wear maps + skin material patch (world-space head/torso frame — GLBs have no UVs).
import * as THREE from "three";
import type { CutLocation } from "@llm-boxing-arena/engine";
import type { WearFrame } from "./wearProjection";
import type { FaceZone, WearState } from "./wear";

const SIZE = 256;

const FACE_UV: Record<FaceZone, { u: number; v: number; r: number }> = {
  leftCheek: { u: 0.34, v: 0.42, r: 0.11 },
  rightCheek: { u: 0.66, v: 0.42, r: 0.11 },
  leftEye: { u: 0.38, v: 0.58, r: 0.09 },
  rightEye: { u: 0.62, v: 0.58, r: 0.09 },
  leftBrow: { u: 0.36, v: 0.72, r: 0.08 },
  rightBrow: { u: 0.64, v: 0.72, r: 0.08 },
  forehead: { u: 0.5, v: 0.82, r: 0.1 },
  nose: { u: 0.5, v: 0.5, r: 0.07 },
};

const CUT_UV: Record<CutLocation, { u: number; v: number }> = {
  "left eyebrow": { u: 0.34, v: 0.74 },
  "right eyebrow": { u: 0.66, v: 0.74 },
  forehead: { u: 0.5, v: 0.86 },
  nose: { u: 0.5, v: 0.52 },
};

const RIBS = { u: 0.5, v: 0.42, r: 0.24 };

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
  ctx.strokeStyle = `rgba(240,35,35,${0.55 + amount * 0.4})`;
  ctx.lineWidth = 2 + amount * 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - 10, y - 12);
  ctx.lineTo(x + 8, y + 16);
  ctx.stroke();
  ctx.fillStyle = `rgba(255,50,45,${0.5 + amount * 0.35})`;
  ctx.beginPath();
  ctx.ellipse(x + 7, y + 18, 4 + amount * 4, 7 + amount * 5, 0.35, 0, Math.PI * 2);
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
    if (wear.swelling > 0.02) {
      blob(ctx, 0.38, 0.56, 0.16 + wear.swelling * 0.05, "120,90,155", 0.42 * wear.swelling);
      blob(ctx, 0.62, 0.56, 0.16 + wear.swelling * 0.05, "120,90,155", 0.42 * wear.swelling);
    }
    for (const [zone, amount] of Object.entries(wear.bruise) as [FaceZone | "ribs", number][]) {
      if (!amount || amount < 0.01) continue;
      if (zone === "ribs") {
        blob(ctx, RIBS.u, RIBS.v, RIBS.r, "90,55,115", 0.55 * amount);
        blob(ctx, RIBS.u, RIBS.v, RIBS.r * 0.6, "160,120,60", 0.32 * amount);
        continue;
      }
      const spot = FACE_UV[zone];
      blob(ctx, spot.u, spot.v, spot.r, "115,45,155", 0.78 * amount);
      blob(ctx, spot.u, spot.v, spot.r * 0.55, "195,125,55", 0.52 * amount);
    }
    for (const [loc, sev] of Object.entries(wear.cuts) as [CutLocation, number][]) {
      if (!sev || sev < 0.05) continue;
      cutStreak(ctx, CUT_UV[loc].u, CUT_UV[loc].v, sev);
    }
    this.texture.needsUpdate = true;
  }

  peakChannel(): number {
    const d = this.ctx.getImageData(0, 0, SIZE, SIZE).data;
    let m = 0;
    for (let i = 0; i < d.length; i += 4) {
      m = Math.max(m, d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0);
    }
    return m;
  }
}

export interface WearUniforms {
  wearTex: { value: THREE.CanvasTexture };
  wearOrigin: { value: THREE.Vector3 };
  wearRight: { value: THREE.Vector3 };
  wearUp: { value: THREE.Vector3 };
  wearForward: { value: THREE.Vector3 };
  wearHalf: { value: THREE.Vector2 };
}

const patched = new WeakSet<THREE.Material>();

const WEAR_VERT = `#include <common>
       varying vec3 vWearWorld;`;

const WEAR_VERT_POS = `#include <worldpos_vertex>
       vWearWorld = worldPosition.xyz;`;

const WEAR_SAMPLE = `
         vec3 off = vWearWorld - WEAR_ORIGIN;
         float depth = dot(off, WEAR_FORWARD);
         if (depth > -0.06) {
           float u = dot(off, WEAR_RIGHT) / WEAR_HALF.x + 0.5;
           float v = dot(off, WEAR_UP) / WEAR_HALF.y + 0.5;
           if (u > 0.04 && u < 0.96 && v > 0.04 && v < 0.96) {
             vec4 wsample = texture2D(wearTex, vec2(u, v));
             float w = max(wsample.r, max(wsample.g, wsample.b));
             w = clamp(w * 1.85, 0.0, 1.0);
             diffuseColor.rgb = mix(diffuseColor.rgb, wsample.rgb, w);
             diffuseColor.rgb = max(diffuseColor.rgb, wsample.rgb * w * 0.92);
             totalEmissiveRadiance += wsample.rgb * w * 0.38;
           }
         }`;

function bindWearPatch(
  mat: THREE.MeshStandardMaterial,
  shader: { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string },
  a: WearUniforms,
  b: WearUniforms | null,
  cacheKey: string,
) {
  shader.uniforms.wearTex = a.wearTex;
  shader.uniforms.wearOrigin = a.wearOrigin;
  shader.uniforms.wearRight = a.wearRight;
  shader.uniforms.wearUp = a.wearUp;
  shader.uniforms.wearForward = a.wearForward;
  shader.uniforms.wearHalf = a.wearHalf;
  if (b) {
    shader.uniforms.wearBOrigin = b.wearOrigin;
    shader.uniforms.wearBRight = b.wearRight;
    shader.uniforms.wearBUp = b.wearUp;
    shader.uniforms.wearBForward = b.wearForward;
    shader.uniforms.wearBHalf = b.wearHalf;
  }
  mat.userData.wearUniforms = shader.uniforms;
  shader.vertexShader = shader.vertexShader.replace("#include <common>", WEAR_VERT);
  shader.vertexShader = shader.vertexShader.replace("#include <worldpos_vertex>", WEAR_VERT_POS);
  const fragHead = `#include <common>
       varying vec3 vWearWorld;
       uniform sampler2D wearTex;
       uniform vec3 wearOrigin;
       uniform vec3 wearRight;
       uniform vec3 wearUp;
       uniform vec3 wearForward;
       uniform vec2 wearHalf;${
         b
           ? `
       uniform vec3 wearBOrigin;
       uniform vec3 wearBRight;
       uniform vec3 wearBUp;
       uniform vec3 wearBForward;
       uniform vec2 wearBHalf;`
           : ""
       }`;
  shader.fragmentShader = shader.fragmentShader.replace("#include <common>", fragHead);
  const sampleA = WEAR_SAMPLE.replace(/WEAR_ORIGIN/g, "wearOrigin")
    .replace(/WEAR_RIGHT/g, "wearRight")
    .replace(/WEAR_UP/g, "wearUp")
    .replace(/WEAR_FORWARD/g, "wearForward")
    .replace(/WEAR_HALF/g, "wearHalf");
  const sampleB = b
    ? WEAR_SAMPLE.replace(/WEAR_ORIGIN/g, "wearBOrigin")
        .replace(/WEAR_RIGHT/g, "wearBRight")
        .replace(/WEAR_UP/g, "wearBUp")
        .replace(/WEAR_FORWARD/g, "wearBForward")
        .replace(/WEAR_HALF/g, "wearBHalf")
    : "";
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <color_fragment>",
    `#include <color_fragment>
       {${sampleA}
       }${b ? `{${sampleB}}` : ""}`,
  );
  mat.customProgramCacheKey = () => cacheKey;
}

export function patchWearMaterial(mat: THREE.MeshStandardMaterial, shared: WearUniforms) {
  if (patched.has(mat)) return;
  patched.add(mat);
  mat.onBeforeCompile = (shader) => bindWearPatch(mat, shader, shared, null, "wear-world-v4");
  mat.needsUpdate = true;
}

/** Head + torso frames on one skinned body mesh (slugger BodyMesh). */
export function patchWearMaterialHeadTorso(mat: THREE.MeshStandardMaterial, head: WearUniforms, torso: WearUniforms) {
  if (patched.has(mat)) return;
  patched.add(mat);
  mat.onBeforeCompile = (shader) => bindWearPatch(mat, shader, head, torso, "wear-world-dual");
  mat.needsUpdate = true;
}

export function syncWearUniforms(u: WearUniforms, frame: WearFrame) {
  u.wearOrigin.value.copy(frame.origin);
  u.wearRight.value.copy(frame.right);
  u.wearUp.value.copy(frame.up);
  u.wearForward.value.copy(frame.forward);
  u.wearHalf.value.set(frame.halfW, frame.halfH);
}