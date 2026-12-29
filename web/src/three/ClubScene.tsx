import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { CameraRig } from './CameraRig';
import { ClubModel } from './club/ClubModel';
import { ClubPlan } from './club/ClubPlan';
import { useStore } from '../app/store';

/** The one persistent canvas. Mounted at the root, never unmounted; routes only move the camera. */
export default function ClubScene({ tier, active }: { tier: 'desktop' | 'mobile'; active: boolean }) {
  const setWorldReady = useStore((s) => s.setWorldReady);
  const tone = useStore((s) => s.mapSlot?.tone);
  const light = tier === 'mobile';
  return (
    <Canvas
      frameloop={active ? 'always' : 'never'}
      shadows={{ type: THREE.PCFShadowMap }}
      dpr={light ? [1, 1.5] : [1, 1.75]}
      gl={{ antialias: true, alpha: false, toneMapping: THREE.NoToneMapping }}
      camera={{ fov: 40, near: 1, far: 1400, position: [-50, 110, 90] }}
      onCreated={({ gl }) => {
        gl.setClearColor('#071410');
        requestAnimationFrame(() => setWorldReady(true));
      }}
    >
      {tone ? <ClubPlan tone={tone} /> : <><ClubModel light={light} /><CameraRig /></>}
    </Canvas>
  );
}
