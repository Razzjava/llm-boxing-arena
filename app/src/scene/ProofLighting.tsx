import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";

/** Extra key/fill when the idle proof scene is active so dark skin + wear marks read clearly. */
export function ProofLighting() {
  const key = useRef<THREE.DirectionalLight>(null);
  const fill = useRef<THREE.DirectionalLight>(null);
  const amb = useRef<THREE.AmbientLight>(null);
  const camKey = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const arena = window as typeof window & {
      __arena?: { proof?: { solo: unknown; idle: boolean }; camLock?: { pos: number[]; look: number[] } };
    };
    const proof = arena.__arena?.proof;
    const on = !!(proof?.idle && proof.solo);
    const i = on ? 3.6 : 0;
    const f = on ? 1.35 : 0;
    const a = on ? 0.55 : 0;
    if (key.current) key.current.intensity = i;
    if (fill.current) fill.current.intensity = f;
    if (amb.current) amb.current.intensity = a;
    const lock = arena.__arena?.camLock;
    if (camKey.current) {
      if (on && lock) {
        camKey.current.position.set(lock.pos[0] ?? 0, lock.pos[1] ?? 0, lock.pos[2] ?? 0);
        camKey.current.intensity = 2.2;
      } else camKey.current.intensity = 0;
    }
  });
  return (
    <>
      <ambientLight ref={amb} intensity={0} />
      <directionalLight ref={key} position={[0.1, 1.72, 2.35]} color="#fff9f2" />
      <directionalLight ref={fill} position={[-1.4, 1.55, 1.35]} color="#c8d8ff" />
      <pointLight ref={camKey} intensity={0} distance={5} decay={2} color="#fff4e8" />
    </>
  );
}

/** Gentle front fill during normal fights so faces are not crushed to black. */
export function FaceFillLight() {
  return <directionalLight position={[0.4, 2.1, 5.2]} intensity={0.58} color="#fff0e0" />;
}