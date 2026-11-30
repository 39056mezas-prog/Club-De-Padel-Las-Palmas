import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { SparkRenderer, SplatMesh } from '@sparkjsdev/spark';
import { useStore } from '../app/store';
import { SPLAT_TO_METRES, SPLAT_URL } from './shots';

/** Spark splat inside the persistent R3F canvas. Created imperatively so React
    re-renders never reload a 6–14 MB file. */
export function Splat({ tier }: { tier: 'desktop' | 'mobile' }) {
  const { gl, scene, invalidate } = useThree();
  const setSplat = useStore((s) => s.setSplat);

  useEffect(() => {
    const spark = new SparkRenderer({ renderer: gl, minAlpha: 0.02 });
    scene.add(spark);
    const mesh = new SplatMesh({
      url: SPLAT_URL[tier],
      onProgress: (e) => { if (e.lengthComputable) setSplat({ splatProgress: e.loaded / e.total }); },
    });
    mesh.scale.setScalar(SPLAT_TO_METRES);
    scene.add(mesh);
    let alive = true;
    mesh.initialized
      .then(() => { if (alive) { setSplat({ splatReady: true, splatProgress: 1 }); invalidate(); } })
      .catch(() => alive && setSplat({ splatFailed: true }));
    return () => {
      alive = false;
      scene.remove(mesh); scene.remove(spark);
      mesh.dispose();
    };
  }, [gl, scene, tier, setSplat, invalidate]);

  return null;
}
