import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { CameraRig } from './CameraRig';
import { ClubModel } from './club/ClubModel';
import { useStore } from '../app/store';

/** The one persistent canvas. Mounted at the root, never unmounted; routes only move the camera. */
export default function ClubScene({ tier, active }: { tier: 'desktop' | 'mobile'; active: boolean }) {
  const setWorldReady = useStore((s) => s.setWorldReady);
  const light = tier === 'mobile';
  return (
    <Canvas
      frameloop={active ? 'always' : 'never'}
      shadows={light ? false : { type: THREE.PCFShadowMap }}
      dpr={light ? [1, 1.3] : [1, 1.75]}
      gl={{ antialias: !light, powerPreference: 'high-performance', alpha: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.98 }}
      camera={{ fov: 50, near: 0.5, far: 1200, position: [70, 95, 140] }}
      onCreated={({ gl, scene }) => {
        gl.setClearColor('#071410');
        scene.fog = new THREE.Fog(0x5a6f8c, 170, 430);
        requestAnimationFrame(() => setWorldReady(true));
      }}
    >
      <ClubModel light={light} />
      <CameraRig />
    </Canvas>
  );
}
