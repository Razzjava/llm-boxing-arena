// Canvas wear maps + skin material patch (world-space head/torso frame — GLBs have no UVs).
import * as THREE from "three";
import type { CutLocation } from "@llm-boxing-arena/engine";
import type { WearFrame } from "./wearProjection";
import type { FaceZone, WearState } from "./wear";

const SIZE = 256;

const ZONE_UV: Record<FaceZone, { u: number; v: number; r: number }> = {
  leftCheek: { u: 0.34, v: 0.42, r: 0.062 },
  rightCheek: { u: 0.66, v: 0.42, r: 0.062 },
  leftEye: { u: 0.38, v: 0.46, r: 0.056 },
  rightEye: { u: 0.62, v: 0.46, r: 0.056 },
  leftBrow: { u: 0.36, v: 0.54, r: 0.044 },
  rightBrow: { u: 0.64, v: 0.54, r: 0.044 },
  forehead: { u: 0.5, v: 0.62, r: 0.046 },
  nose: { u: 0.5, v: 0.5, r: 0.03 },
};

const CUT_UV: Record<CutLocation, { u: number; v: number }> = {
  "left eyebrow": { u: 0.36, v: 0.54 },
  "right eyebrow": { u: 0.64, v: 0.54 },
  forehead: { u: 0.5, v: 0.62 },
  nose: { u: 0.5, v: 0.5 },
};

const RIBS_SIDE = { u: 0.19, v: 0.46, r: 0.088 };
const CHIN_PROBE_V = 0.38;

function hookEyeSide(wear: WearState): boolean {
  const left =
    (wear.bruise.leftEye ?? 0) + (wear.bruise.leftCheek ?? 0) * 0.55 + (wear.bruise.leftBrow ?? 0) * 0.35;
  const right =
    (wear.bruise.rightEye ?? 0) + (wear.bruise.rightCheek ?? 0) * 0.55 + (wear.bruise.rightBrow ?? 0) * 0.35;
  return left >= right;
}

function softBlob(
  ctx: CanvasRenderingContext2D,
  u: number,
  v: number,
  r: number,
  rgb: string,
  alpha: number,
) {
  if (alpha <= 0.004) return;
  const x = u * SIZE;
  const y = (1 - v) * SIZE;
  const rad = r * SIZE;
  const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(0.45, `rgba(${rgb},${alpha * 0.5})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, rad, 0, Math.PI * 2);
  ctx.fill();
}

function bruiseMark(ctx: CanvasRenderingContext2D, u: number, v: number, r: number, amount: number) {
  const a = Math.min(1, amount);
  softBlob(ctx, u, v, r, "58,12,82", 0.82 * a);
  softBlob(ctx, u, v, r * 0.45, "145,22,38", 0.62 * a);
  softBlob(ctx, u + r * 0.12, v - r * 0.08, r * 0.28, "220,48,58", 0.38 * a);
}

function cheekFlush(ctx: CanvasRenderingContext2D, u: number, v: number, amount: number) {
  bruiseMark(ctx, u, v, 0.055, amount * 0.85);
  softBlob(ctx, u, v, 0.04, "175,35,48", 0.35 * amount);
}

function eyeSocketSwelling(ctx: CanvasRenderingContext2D, u: number, v: number, swelling: number) {
  const s = Math.min(1, swelling);
  softBlob(ctx, u, v, 0.085 + s * 0.025, "55,22,78", 0.5 * s);
  bruiseMark(ctx, u, v, 0.07, s * 0.95);
  softBlob(ctx, u, v, 0.11 + s * 0.02, "90,40,105", 0.28 * s);
}

function browCut(ctx: CanvasRenderingContext2D, u: number, v: number, amount: number) {
  const x = u * SIZE;
  const y = (1 - v) * SIZE;
  const a = 0.55 + amount * 0.45;
  ctx.save();
  ctx.strokeStyle = `rgba(215,25,32,${a})`;
  ctx.lineWidth = 1.1 + amount * 1.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - 16, y + 2);
  ctx.lineTo(x + 12, y - 2);
  ctx.stroke();
  ctx.lineWidth = 0.9 + amount * 0.6;
  ctx.strokeStyle = `rgba(240,55,50,${a * 0.85})`;
  ctx.beginPath();
  ctx.moveTo(x + 5, y);
  ctx.lineTo(x + 7, y + 4);
  ctx.lineTo(x + 6, y + 20);
  ctx.stroke();
  ctx.fillStyle = `rgba(255,40,38,${a * 0.65})`;
  ctx.beginPath();
  ctx.ellipse(x + 6, y + 22, 1.5 + amount * 2, 4 + amount * 3, 0.2, 0, Math.PI * 2);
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
    const hookLeft = hookEyeSide(wear);
    const hookEye = hookLeft ? ZONE_UV.leftEye : ZONE_UV.rightEye;

    if (wear.swelling > 0.02) eyeSocketSwelling(ctx, hookEye.u, hookEye.v, wear.swelling);

    for (const [zone, amount] of Object.entries(wear.bruise) as [FaceZone | "ribs", number][]) {
      if (!amount || amount < 0.01) continue;
      if (zone === "ribs") {
        bruiseMark(ctx, RIBS_SIDE.u, RIBS_SIDE.v, RIBS_SIDE.r, amount);
        softBlob(ctx, RIBS_SIDE.u - 0.03, RIBS_SIDE.v, RIBS_SIDE.r * 0.55, "48,12,62", 0.4 * amount);
        continue;
      }
      if (zone === "nose" && amount < 0.22) continue;
      const spot = ZONE_UV[zone];
      if (zone === "leftCheek" || zone === "rightCheek") cheekFlush(ctx, spot.u, spot.v, amount);
      else if (zone === "leftEye" || zone === "rightEye") bruiseMark(ctx, spot.u, spot.v, spot.r, amount);
      else bruiseMark(ctx, spot.u, spot.v, spot.r * 0.85, amount * 0.75);
    }

    for (const [loc, sev] of Object.entries(wear.cuts) as [CutLocation, number][]) {
      if (!sev || sev < 0.05) continue;
      const spot = CUT_UV[loc];
      browCut(ctx, spot.u, spot.v, sev);
    }

    this.texture.needsUpdate = true;
  }

  regionMean(u: number, v: number, r: number): number {
    const x0 = Math.floor((u - r) * SIZE);
    const x1 = Math.floor((u + r) * SIZE);
    const y0 = Math.floor((1 - v - r) * SIZE);
    const y1 = Math.floor((1 - v + r) * SIZE);
    const d = this.ctx.getImageData(0, 0, SIZE, SIZE).data;
    let sum = 0;
    let n = 0;
    const rPx = r * SIZE;
    const cx = u * SIZE;
    const cy = (1 - v) * SIZE;
    for (let y = Math.max(0, y0); y < Math.min(SIZE, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(SIZE, x1); x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > rPx * rPx) continue;
        const i = (y * SIZE + x) << 2;
        sum += Math.max(d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0);
        n++;
      }
    }
    return n ? sum / n : 0;
  }

  regionEyeVsChin(wear: WearState): { eye: number; chin: number } {
    this.paint(wear);
    const hookLeft = hookEyeSide(wear);
    const eye = hookLeft ? ZONE_UV.leftEye : ZONE_UV.rightEye;
    return {
      eye: this.regionMean(eye.u, eye.v, 0.085),
      chin: this.regionMean(0.5, CHIN_PROBE_V, 0.07),
    };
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

const WEAR_SAMPLE_BASE = `
         vec3 off = vWearWorld - WEAR_ORIGIN;
         float depth = dot(off, WEAR_FORWARD);
         if (depth > WEAR_DEPTH_MIN && depth < WEAR_DEPTH_MAX) {
           float u = dot(off, WEAR_RIGHT) / WEAR_HALF.x + 0.5;
           float v = dot(off, WEAR_UP) / WEAR_HALF.y + 0.5;
           WEAR_V_FLIP
           if (u > 0.06 && u < 0.94 && v > 0.06 && v < 0.94) {
             vec4 wsample = texture2D(wearTex, vec2(u, v));
             float w = max(wsample.r, max(wsample.g, wsample.b));
             w = clamp(w * 3.25, 0.0, 1.0);
             vec3 wcol = wsample.rgb;
             float skinL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
             float darkBoost = smoothstep(0.38, 0.14, skinL);
             w = clamp(w * (1.0 + darkBoost * 2.85), 0.0, 1.0);
             diffuseColor.rgb = mix(diffuseColor.rgb, wcol, w * 0.96);
             float sheen = w * (wcol.r * 0.72 + wcol.b * 0.42) * (1.0 + darkBoost * 0.8);
             diffuseColor.rgb += vec3(sheen * 1.25, sheen * 0.12, sheen * 0.82);
             diffuseColor.rgb = max(diffuseColor.rgb, wcol * w * (1.05 + darkBoost * 0.55));
             totalEmissiveRadiance += wcol * w * (1.15 + darkBoost * 1.1);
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

  const headSample = WEAR_SAMPLE_BASE.replace("WEAR_V_FLIP", "")
    .replace(/WEAR_ORIGIN/g, "wearOrigin")
    .replace(/WEAR_RIGHT/g, "wearRight")
    .replace(/WEAR_UP/g, "wearUp")
    .replace(/WEAR_FORWARD/g, "wearForward")
    .replace(/WEAR_HALF/g, "wearHalf")
    .replace(/WEAR_DEPTH_MIN/g, "-0.02")
    .replace(/WEAR_DEPTH_MAX/g, b ? "0.085" : "0.2");

  const torsoSample = WEAR_SAMPLE_BASE.replace("WEAR_V_FLIP", "")
    .replace(/WEAR_ORIGIN/g, b ? "wearBOrigin" : "wearOrigin")
    .replace(/WEAR_RIGHT/g, b ? "wearBRight" : "wearRight")
    .replace(/WEAR_UP/g, b ? "wearBUp" : "wearUp")
    .replace(/WEAR_FORWARD/g, b ? "wearBForward" : "wearForward")
    .replace(/WEAR_HALF/g, b ? "wearBHalf" : "wearHalf")
    .replace(/WEAR_DEPTH_MIN/g, "-0.05")
    .replace(/WEAR_DEPTH_MAX/g, "0.28");

  const sampleA = headSample;
  const sampleB = b ? torsoSample : "";

  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <color_fragment>",
    `#include <color_fragment>
       {${sampleA}
       }${b ? `{${sampleB}}` : ""}`,
  );
  mat.customProgramCacheKey = () => `${cacheKey}-dskin-v18`;
}

export function patchWearMaterial(mat: THREE.MeshStandardMaterial, shared: WearUniforms) {
  if (patched.has(mat)) return;
  patched.add(mat);
  mat.onBeforeCompile = (shader) => bindWearPatch(mat, shader, shared, null, "wear-world-v17");
  mat.needsUpdate = true;
}

/** Head + torso frames on one skinned body mesh (slugger BodyMesh). */
export function patchWearMaterialHeadTorso(mat: THREE.MeshStandardMaterial, head: WearUniforms, torso: WearUniforms) {
  if (patched.has(mat)) return;
  patched.add(mat);
  mat.onBeforeCompile = (shader) => bindWearPatch(mat, shader, head, torso, "wear-world-dual-v17");
  mat.needsUpdate = true;
}

export function syncWearUniforms(u: WearUniforms, frame: WearFrame) {
  u.wearOrigin.value.copy(frame.origin);
  u.wearRight.value.copy(frame.right);
  u.wearUp.value.copy(frame.up);
  u.wearForward.value.copy(frame.forward);
  u.wearHalf.value.set(frame.halfW, frame.halfH);
}