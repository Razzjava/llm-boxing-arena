import { describe, expect, it } from "vitest";
import { DEMO_BUILDS, DEMO_CONTROLLERS, runFight } from "@llm-boxing-arena/engine";
import { buildTimeline } from "../src/playback/timeline";
import { wearAt, wearIntensity } from "../src/scene/wear";
import { validateFaceCamera } from "../src/scene/faceCamera";
import * as THREE from "three";
import { faceCameraShot } from "../src/scene/faceCamera";

describe("wearAt", () => {
  it("accumulates cuts and bruises for seed 11 slugger by round 10", async () => {
    const outcome = await runFight(DEMO_BUILDS.slugger, DEMO_BUILDS.swarmer, DEMO_CONTROLLERS.slugger, DEMO_CONTROLLERS.swarmer, 11);
    expect(outcome.status).toBe("completed");
    if (outcome.status !== "completed") return;
    const tl = buildTimeline(outcome.log);
  const late = tl.segments.find((s) => s.kind === "exchange" && s.round === 10);
    expect(late).toBeTruthy();
    const T = (late!.start + late!.duration) * 0.95;
    const fresh = wearAt(tl, "a", 0);
    const worn = wearAt(tl, "a", T);
    expect(fresh.cuts).toEqual({});
    expect(Object.keys(worn.cuts).length).toBeGreaterThan(0);
    expect((worn.bruise.leftCheek ?? 0) + (worn.bruise.rightCheek ?? 0)).toBeGreaterThan(0.05);
    expect(worn.bruise.ribs ?? 0).toBeGreaterThan(0.05);
    expect(worn.swelling).toBeGreaterThan(0.05);
    expect(wearIntensity(worn)).toBeGreaterThan(0.2);
    expect(wearIntensity(fresh)).toBeLessThan(0.01);
  });

  it("matches on replay at the same timestamps", async () => {
    const outcome = await runFight(DEMO_BUILDS.slugger, DEMO_BUILDS.swarmer, DEMO_CONTROLLERS.slugger, DEMO_CONTROLLERS.swarmer, 11);
    if (outcome.status !== "completed") return;
    const tl = buildTimeline(outcome.log);
    for (const T of [0, 40, 120, tl.duration * 0.5]) {
      expect(wearAt(tl, "a", T)).toEqual(wearAt(tl, "a", T));
    }
  });
});

describe("face camera geometry", () => {
  it("places the camera in front of the head forward axis", () => {
    const root = new THREE.Group();
    const rig = {
      root,
      bones: { head: new THREE.Bone() },
      headForwardLocal: new THREE.Vector3(0, 0, 1),
      world: (k: string, out = new THREE.Vector3()) => {
        if (k === "head") rig.bones.head.getWorldPosition(out);
        return out;
      },
    } as unknown as import("../src/scene/rig").CharacterRig;
    rig.bones.head.position.set(0, 1.55, 0);
    rig.bones.head.rotation.set(0, 0.35, 0);
    root.add(rig.bones.head);
    root.updateMatrixWorld(true);
    const shot = faceCameraShot(rig, 0.9);
    const check = validateFaceCamera(rig, shot.pos, 0.9);
    expect(check.forwardNearerThanBack).toBe(true);
    const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 50);
    cam.position.copy(shot.pos);
    cam.lookAt(shot.look);
    cam.updateMatrixWorld(true);
    const eye = rig.world("head", new THREE.Vector3());
    const fwd = new THREE.Vector3(0, 0, 1).transformDirection(rig.bones.head.matrixWorld);
    const pt = eye.clone().add(fwd.multiplyScalar(0.1));
    pt.project(cam);
    expect(pt.z).toBeLessThan(1);
    expect(Math.abs(pt.x)).toBeLessThan(0.85);
    expect(Math.abs(pt.y)).toBeLessThan(0.85);
  });
});