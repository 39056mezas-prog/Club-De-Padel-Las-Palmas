import { Canvas } from '@react-three/fiber';
import { CameraRig } from './CameraRig';
import { Splat } from './Splat';

/** The one persistent canvas: the Spirula scan of the club. Mounted at the root, never unmounted;
    routes only move the camera. */
export default function ClubScene({ tier, active }: { tier: 'desktop' | 'mobile'; active: boolean }) {
  return (
    <Canvas
      frameloop={active ? 'always' : 'never'}
      dpr={tier === 'mobile' ? [1, 1.5] : [1, 1.75]}
      gl={{ antialias: false, powerPreference: 'high-performance', alpha: false }}
      camera={{ fov: 60, near: 0.1, far: 400, position: [0, 2, 10] }}
      onCreated={({ gl }) => gl.setClearColor('#071410')}
    >
      <Splat tier={tier} />
      <CameraRig />
    </Canvas>
  );
}
