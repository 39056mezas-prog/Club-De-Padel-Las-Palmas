import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { CameraRig } from './CameraRig';
import { ClubModel } from './club/ClubModel';
import { ClubPlan } from './club/ClubPlan';
import { useStore } from '../app/store';

/** The one persistent canvas. Mounted at the root, never unmounted; routes only move the camera. */
export default function ClubScene({ tier, active }: { tier: 'desktop' | 'mobile'; active: boolean }) {
  const setWorldReady = useStore((s) => s.setWorldReady);
  const plan = useStore((s) => !!s.mapSlot);
  const light = tier === 'mobile';
  return (
    <Canvas
      frameloop={active ? 'always' : 'never'}
      shadows={{ type: THREE.PCFShadowMap }}
      dpr={plan ? [1, 3] : light ? [1, 1.5] : [1, 1.75]} // the map on /reservar is small: draw it at the screen's full sharpness
      gl={{ antialias: true, alpha: true, toneMapping: THREE.NoToneMapping }}
      camera={{ fov: 40, near: 1, far: 1400, position: [-50, 110, 90] }}
      onCreated={({ gl }) => {
        gl.setClearColor('#f5f2ea');
        requestAnimationFrame(() => setWorldReady(true));
      }}
    >
      {plan ? <ClubPlan /> : <><ClubModel light={light} /><CameraRig /></>}
    </Canvas>
  );
}
