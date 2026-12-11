// Drives both boxers and the referee every frame from the choreography at the current fight time.
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { useArenaGLTF } from "./loaders";
import * as THREE from "three";
import type { BoxerBuild, Side } from "@llm-boxing-arena/engine";
import type { Timeline } from "../playback/timeline";
import { vitalsAt } from "../playback/timeline";
import type { PlaybackStore } from "../playback/store";
import { layoutAt, smooth, type Layout } from "./choreo";
import { SWEAT_COUNT } from "./impact";
import { frameOf, placeRoot, poseFightersAt } from "./pose";
import { BASE_SCALE, CharacterRig, rotateWorldAxis, solveTwoBone } from "./rig";
import { characterLook } from "./fighterLook";
import { robeVisible } from "./kit";
import { wearAt, wearIntensity } from "./wear";
import {
  countFaceVertsInView,
  faceCameraShot,
  headForwardWorld,
  projectInFrame,
  torsoProofShot,
  validateFaceCamera,
} from "./faceCamera";
import { placeProofSolo, poseIdle, proofCameraBodySign, proofYawForSide } from "./proofMode";

export const BOXER_URL = "/assets/boxer.glb";
export const BOXER_B_URL = "/assets/boxer-b.glb";
export const REFEREE_URL = "/assets/referee.glb";
export { CORNER_COLORS } from "./kit";
export { bodyFor } from "./bodyShape";

const UP = new THREE.Vector3(0, 1, 0);
const v = () => new THREE.Vector3();
const loop = (t: number, d: number) => ((t % d) + d) % d;

function driveReferee(rig: CharacterRig, layout: Layout, boxers: Record<Side, CharacterRig>, T: number) {
  const r = layout.ref;
  placeRoot(rig, r);
  const walking = r.action === "walk";
  rig.pose(walking ? { Walk: { time: loop(T * 1.4, rig.clipDuration("Walk")), weight: 1 } } : { Idle: { time: loop(T * 0.5, rig.clipDuration("Idle")), weight: 1 } });
  rig.root.updateMatrixWorld(true);
  const { fwd, left } = frameOf(r.yaw);
  const b = rig.bones;
  const sh = (hand: "L" | "R") => rig.world(hand === "L" ? "upperL" : "upperR");
  const side = (hand: "L" | "R") => left.clone().multiplyScalar(hand === "L" ? 1 : -1);
  const targets: Partial<Record<"L" | "R", THREE.Vector3>> = {};
  if (r.action === "break") {
    for (const h of ["L", "R"] as const) targets[h] = sh(h).addScaledVector(fwd, 0.55).addScaledVector(side(h), 0.25).addScaledVector(UP, -0.05);
  } else if (r.action === "count") {
    rotateWorldAxis(b.abdomen, left, 0.35);
    const k = smooth(Math.min(1, r.phase / 0.45));
    const top = sh("R").addScaledVector(UP, 0.45).addScaledVector(fwd, 0.15);
    const bottom = sh("R").addScaledVector(UP, -0.25).addScaledVector(fwd, 0.55);
    targets.R = top.lerp(bottom, k);
  } else if (r.action === "wave") {
    const s = Math.sin(r.phase * 9);
    for (const h of ["L", "R"] as const) targets[h] = sh(h).addScaledVector(UP, 0.35).addScaledVector(fwd, 0.25).addScaledVector(side(h), 0.1 + 0.35 * s * (h === "L" ? 1 : -1));
  } else if (r.action === "raise" && r.raise) {
    const lift = smooth(r.phase / 0.8);
    const raiseFor = (s: Side, hand: "L" | "R") => {
      const fist = boxers[s].world(s === "a" ? "fistL" : "fistR");
      targets[hand] = sh(hand).addScaledVector(UP, -0.3).lerp(fist, lift);
    };
    const handToward = (s: Side): "L" | "R" => (left.dot(v().copy(boxers[s].root.position).sub(rig.root.position)) > 0 ? "L" : "R");
    if (r.raise === "both") {
      raiseFor("a", handToward("a"));
      raiseFor("b", handToward("b"));
    } else raiseFor(r.raise, handToward(r.raise));
  }
  for (const h of ["L", "R"] as const) {
    const t = targets[h];
    if (!t) continue;
    const pole = sh(h).addScaledVector(UP, -0.6).addScaledVector(side(h), 0.4).addScaledVector(fwd, -0.2);
    solveTwoBone(h === "L" ? b.upperL : b.upperR, h === "L" ? b.lowerL : b.lowerR, h === "L" ? b.fistL : b.fistR, t, pole, 1);
  }
}

export function Fighters({ tl, store, quality }: { tl: Timeline; store: PlaybackStore; quality: "high" | "low" }) {
  const boxer = useArenaGLTF(BOXER_URL);
  const boxerB = useArenaGLTF(BOXER_B_URL);
  const referee = useArenaGLTF(REFEREE_URL);
  const { a: buildA, b: buildB } = tl.log.builds;

  const rigs = useMemo(() => {
    return {
      a: new CharacterRig(boxer.scene, boxer.animations, characterLook("a", buildA)),
      b: new CharacterRig(boxerB.scene, boxerB.animations, characterLook("b", buildB)),
      ref: new CharacterRig(referee.scene, referee.animations, {
        skin: "#d9a982",
        colors: { Shirt: "#e9eef5", Pants: "#15161a", Belt: "#0a0a0a", Hair: "#2b2118" },
        boots: "#0d0d0d",
        scale: BASE_SCALE * 0.97,
      }),
    };
  }, [boxer, boxerB, referee, buildA, buildB]);

  const sweat = useMemo(() => {
    const group = new THREE.Group();
    const geo = new THREE.SphereGeometry(1, 6, 5);
    for (let i = 0; i < SWEAT_COUNT; i++) {
      const drop = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: "#d5e6f5", transparent: true, opacity: 0.72, roughness: 0.25 }));
      drop.castShadow = false;
      drop.visible = false;
      group.add(drop);
    }
    return group;
  }, []);

  useEffect(() => {
    for (const r of [rigs.a, rigs.b, rigs.ref]) r.root.traverse((o) => ((o as THREE.Mesh).castShadow = quality === "high"));
    const win = window as typeof window & { __arena?: Record<string, unknown> };
    win.__arena = {
      ...win.__arena,
      rigs,
      proof: { solo: null as Side | null, idle: false },
      setProofMode: (solo: Side | null, idle: boolean) => {
        const p = (win.__arena as { proof: { solo: Side | null; idle: boolean } }).proof;
        p.solo = solo;
        p.idle = idle;
      },
      setCosmeticLook: (side: Side, hair: import("@llm-boxing-arena/engine").BoxerLook["hair"], beard: boolean) => {
        rigs[side].setCosmetic({ hair, beard });
      },
      torsoProofCamera: (side: Side, distance = 1.35) => {
        const rig = rigs[side];
        const T = store.T;
        placeProofSolo(rig, proofYawForSide(side));
        poseIdle(rig, T);
        rig.root.updateMatrixWorld(true);
        rig.recalibrateHeadForward();
        rig.applyWear(wearAt(tl, side, T));
        const shot = torsoProofShot(rig, distance, proofCameraBodySign(side));
        return {
          pos: [shot.pos.x, shot.pos.y, shot.pos.z],
          look: [shot.look.x, shot.look.y, shot.look.z],
        };
      },
      faceCamera: (side: Side, distance = 0.9) => {
        const rig = rigs[side];
        const T = store.T;
        placeProofSolo(rig, proofYawForSide(side));
        poseIdle(rig, T);
        rig.root.updateMatrixWorld(true);
        rig.recalibrateHeadForward();
        rig.applyWear(wearAt(tl, side, T));
        const shot = faceCameraShot(rig, distance, proofCameraBodySign(side));
        const validate = validateFaceCamera(rig, shot.pos, distance);
        const cam = new THREE.PerspectiveCamera(50, 1280 / 720, 0.1, 50);
        cam.position.copy(shot.pos);
        cam.lookAt(shot.look);
        cam.updateMatrixWorld(true);
        const frame = projectInFrame(rig, cam, 1280, 720);
        const faceVertsInView = countFaceVertsInView(rig, cam);
        return {
          pos: [shot.pos.x, shot.pos.y, shot.pos.z],
          look: [shot.look.x, shot.look.y, shot.look.z],
          validate: { ...validate, forwardInsideFrame: frame.forwardInside, faceVertsInView },
          forward: headForwardWorld(rig).toArray(),
        };
      },
      setRefVisible: (visible: boolean) => {
        rigs.ref.root.visible = visible;
        rigs.ref.root.scale.setScalar(visible ? 1 : 0.0001);
      },
      wearAt: (side: Side, t: number) => wearAt(tl, side, t),
      wearIntensity: (side: Side, t: number) => wearIntensity(wearAt(tl, side, t)),
      syncProofWear: (side: Side) => {
        const rig = rigs[side];
        const T = store.T;
        placeProofSolo(rig, proofYawForSide(side));
        poseIdle(rig, T);
        rig.recalibrateHeadForward();
        rig.applyWear(wearAt(tl, side, T));
      },
      wearCanvasPeak: (side: Side) => rigs[side].wearCanvasPeak(),
      wearCanvasEyeVsChin: (side: Side, t: number) =>
        rigs[side].wearCanvasEyeVsChin(wearAt(tl, side, t)),
    };
  }, [rigs, quality, store, tl]);

  useFrame(() => {
    const arena = window as typeof window & {
      __arena?: {
        camLock?: unknown;
        proof?: { solo: Side | null; idle: boolean };
      };
    };
    const lockCam = arena.__arena?.camLock;
    rigs.ref.root.visible = !lockCam;
    rigs.ref.root.scale.setScalar(lockCam ? 0.0001 : 1);
    const T = store.T;
    const proof = arena.__arena?.proof;
    if (proof?.idle && proof.solo) {
      const side = proof.solo;
      rigs.a.root.visible = side === "a";
      rigs.b.root.visible = side === "b";
      const rig = rigs[side];
      placeProofSolo(rig, proofYawForSide(side));
      poseIdle(rig, T);
      rig.recalibrateHeadForward();
      rig.setRobeVisible(false);
      rig.applyWear(wearAt(tl, side, T));
      rigs.ref.root.visible = false;
      return;
    }
    rigs.a.root.visible = true;
    rigs.b.root.visible = true;
    const layout = layoutAt(tl, T);
    const vit = vitalsAt(tl, T);
    const lead = (build: BoxerBuild): "L" | "R" => (build.stance === "southpaw" ? "R" : "L");
    const posed = poseFightersAt(rigs, tl, T, { a: lead(buildA), b: lead(buildB) }, {
      a: vit.a.hurt,
      b: vit.b.hurt,
    });
    const robed = robeVisible(tl, T);
    rigs.a.setRobeVisible(robed);
    rigs.b.setRobeVisible(robed);
    rigs.a.applyWear(wearAt(tl, "a", T));
    rigs.b.applyWear(wearAt(tl, "b", T));
    driveReferee(rigs.ref, layout, { a: rigs.a, b: rigs.b }, T);
    sweat.children.forEach((child, i) => {
      const drop = posed.sweat[i];
      const mesh = child as THREE.Mesh;
      mesh.visible = !!drop && drop.s > 0.004;
      if (!drop) return;
      mesh.position.set(drop.x, drop.y, drop.z);
      mesh.scale.setScalar(drop.s);
    });
  });

  return (
    <>
      <primitive object={rigs.a.root} />
      <primitive object={rigs.b.root} />
      <primitive object={rigs.ref.root} />
      <primitive object={sweat} />
    </>
  );
}