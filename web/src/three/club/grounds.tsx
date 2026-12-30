/* The gardens around the courts on the booking map: paved plaza, planted beds, hedges and the entrance road.
   Drawn once on a canvas in world metres; the beds' bushes are instanced on top. */
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { MAP_2D } from '../../content/courts';
import { COURT_PLACES } from './layout';

type P = readonly [number, number];
const BEDS: P[][] = [
  [[-110, -70], [-68, -52], [-65, -12], [-67, 16], [-61, 42], [-64, 80], [-110, 80]],
  [[-60, -45], [-42, -43], [-39, -24], [-46, -17], [-61, -15]],
  [[-11, -40], [-7, -38], [-8, -14], [-11, -15]],
  [[4, -12], [10, -14], [9, -1], [5, 6], [2, 1]],
  [[10, -44], [50, -34], [53, -8], [30, -7], [13, -17]],
  [[-31, 10], [-24, 13], [-25.5, 17], [-31, 16]],
  [[-49, 12], [-43, 11], [-42, 16], [-49, 17]],
  [[-7, 28], [9, 26], [19, 33], [5, 48], [-4, 42]],
  [[50, -8], [110, -30], [110, 90], [58, 60], [50, 26]],
  [[26, 30], [46, 28], [56, 64], [40, 90], [16, 70], [18, 50]],
];
const X0 = -110, Z0 = -80, W = 220, H = 170, K = 9;

const smooth = (g: CanvasRenderingContext2D | Path2D, p: P[]) => {
  const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const s = mid(p[p.length - 1], p[0]);
  g.moveTo(s[0], s[1]);
  p.forEach((a, i) => { const m = mid(a, p[(i + 1) % p.length]); g.quadraticCurveTo(a[0], a[1], m[0], m[1]); });
  g.closePath();
};
const rng = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function draw() {
  const c = document.createElement('canvas');
  c.width = W * K; c.height = H * K;
  const g = c.getContext('2d')!, r = rng(7);
  g.scale(K, K); g.translate(-X0, -Z0);
  g.fillStyle = '#e4ddd2'; g.fillRect(X0, Z0, W, H);
  // paving, barely there
  g.strokeStyle = 'rgba(120,105,85,.09)'; g.lineWidth = 0.14;
  for (let x = X0; x < X0 + W; x += 4) { g.beginPath(); g.moveTo(x, Z0); g.lineTo(x, Z0 + H); g.stroke(); }
  for (let z = Z0; z < Z0 + H; z += 4) { g.beginPath(); g.moveTo(X0, z); g.lineTo(X0 + W, z); g.stroke(); }
  // the entrance road
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [w, col] of [[7.6, '#f3eee6'], [6.4, '#d6d0c5']] as const) {
    g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(1, -90); g.quadraticCurveTo(-3, -20, 0, 4); g.quadraticCurveTo(0, 18, -9, 24); g.quadraticCurveTo(-12, 48, 14, 100); g.stroke();
  }
  for (const b of BEDS) {
    g.beginPath(); smooth(g, b); g.fillStyle = '#54703f'; g.fill();
    g.save(); g.clip();
    for (let i = 0; i < 2600; i++) { const x = X0 + r() * W, z = Z0 + r() * H; g.fillStyle = ['rgba(58,84,44,.35)', 'rgba(140,160,96,.3)', 'rgba(92,112,62,.4)'][i % 3]; g.beginPath(); g.arc(x, z, 0.5 + r() * 1.5, 0, 7); g.fill(); }
    g.restore();
    g.beginPath(); smooth(g, b); g.strokeStyle = '#f4efe6'; g.lineWidth = 0.9; g.stroke();
  }
  // every court and building stands on its own clean slab
  g.fillStyle = '#ece6dc';
  for (const { x, z, w, h } of COURT_PLACES) { g.beginPath(); g.roundRect(x - w / 2 - 1.6, z - h / 2 - 1.6, w + 3.2, h + 3.2, 1); g.fill(); }
  for (const b of [MAP_2D.restaurant, MAP_2D.restroom]) { g.beginPath(); g.roundRect(b.x - b.w / 2 - 1.4, b.y - b.h / 2 - 1.4, b.w + 2.8, b.h + 2.8, 1); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

const clear = (x: number, z: number) => COURT_PLACES.every((c) => Math.abs(x - c.x) > c.w / 2 + 2.4 || Math.abs(z - c.z) > c.h / 2 + 2.4);

function Bushes() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const spots = useMemo(() => {
    const g = document.createElement('canvas').getContext('2d')!, r = rng(23);
    const paths = BEDS.map((b) => { const p = new Path2D(); smooth(p, b); return p; });
    const out: number[][] = [];
    for (let i = 0; i < 20000 && out.length < 1100; i++) {
      const x = -84 + r() * 156, z = -50 + r() * 112;
      if (clear(x, z) && paths.some((p) => g.isPointInPath(p, x, z))) out.push([x, z, 0.45 + r() * r() * 1.3, r()]);
    }
    return out;
  }, []);
  useLayoutEffect(() => {
    const o = new THREE.Object3D(), col = new THREE.Color();
    spots.forEach(([x, z, s, k], i) => {
      o.position.set(x, s * 0.45, z); o.rotation.set(0, k * 6, 0); o.scale.set(s, s * (0.8 + k * 0.5), s * (0.8 + k * 0.4)); o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix); ref.current!.setColorAt(i, col.setHSL(0.23 + k * 0.06, 0.34, 0.13 + k * 0.1));
    });
    ref.current!.instanceMatrix.needsUpdate = true; ref.current!.instanceColor!.needsUpdate = true;
  }, [spots]);
  return <instancedMesh ref={ref} args={[undefined, undefined, spots.length]} castShadow frustumCulled={false}><icosahedronGeometry args={[1, 1]} /><meshLambertMaterial flatShading /></instancedMesh>;
}

export function Grounds() {
  const map = useMemo(draw, []);
  useLayoutEffect(() => () => map.dispose(), [map]);
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[X0 + W / 2, -0.04, Z0 + H / 2]}><planeGeometry args={[W, H]} /><meshBasicMaterial map={map} toneMapped={false} /></mesh>
      {/* plain paving past the drawn part, so a turned map never shows its edge */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.4, 0]}><planeGeometry args={[900, 900]} /><meshBasicMaterial color="#e4ddd2" toneMapped={false} /></mesh>
      <Bushes />
    </>
  );
}
