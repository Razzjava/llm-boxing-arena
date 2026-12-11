// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DEMO_BUILDS, DEMO_CONTROLLERS, runFight } from "@llm-boxing-arena/engine";
import { buildTimeline } from "../src/playback/timeline";
import { clinchedAt } from "../src/scene/choreo";
import { MIN_HEAD_GAP } from "../src/scene/impact";
import { anchorSeparation, poseFightersAt } from "../src/scene/pose";
import { CharacterRig } from "../src/scene/rig";

const here = path.dirname(fileURLToPath(import.meta.url));

function loadGlb(name: string) {
  const buf = fs.readFileSync(path.join(here, "../public/assets", name));
  return new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>((resolve, reject) => {
    new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "", resolve, reject);
  });
}

describe("clinch head separation", () => {
  it("keeps head bones at least 0.38m apart on every sampled clinch frame (seed 11)", async () => {
    const outcome = await runFight(DEMO_BUILDS.slugger, DEMO_BUILDS.swarmer, DEMO_CONTROLLERS.slugger, DEMO_CONTROLLERS.swarmer, 11);
    if (outcome.status !== "completed") throw new Error(outcome.reason);
    const tl = buildTimeline(outcome.log);
    const [base, bald] = await Promise.all([loadGlb("boxer.glb"), loadGlb("boxer-b.glb")]);
    const rigs = {
      a: new CharacterRig(base.scene, base.animations, { skin: "#c58c62", gloves: "#d4141f", trunks: "#b3121b", boots: "#1b1b1b" }),
      b: new CharacterRig(bald.scene, bald.animations, { skin: "#8d5a3b", gloves: "#1b5be0", trunks: "#1746b8", boots: "#f2f2f2", bare: true }),
    };
    const lead = { a: "L" as const, b: "L" as const };
    let clinchSamples = 0;
    for (const seg of tl.segments) {
      if (seg.kind !== "exchange") continue;
      for (let T = seg.start + 0.25; T < seg.start + seg.duration; T += 0.25) {
        if (!clinchedAt(seg, T)) continue;
        poseFightersAt(rigs, tl, T, lead, { a: false, b: false });
        const { head } = anchorSeparation(rigs.a, rigs.b);
        expect(head, `clinch at T=${T.toFixed(2)}`).toBeGreaterThanOrEqual(MIN_HEAD_GAP - 0.01);
        clinchSamples++;
      }
    }
    expect(clinchSamples, "seed 11 log should include clinch intervals").toBeGreaterThan(0);
  });
});