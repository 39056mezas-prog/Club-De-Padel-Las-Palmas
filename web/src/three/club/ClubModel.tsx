/* The nine courts, La Bolea and the grounds, built from the club's plan.
   Ported from the low-poly club in the earlier static build (js/world.js), now as R3F components
   driven by the booking state in the store. */
import { useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../../app/store';
import { MAP_2D } from '../../content/courts';
import { COURT_PLACES, SITE, WALL, deg, su, sx, sz, type CourtPlace } from './layout';
import { courtTexture, numberTexture, signTexture, skyTexture, type LabelState } from './textures';

const SURFACE_COLOR = { glass: '#2f86c9', clay: '#c2593a', solo: '#9ec93a' } as const;

/* shared materials */
const M = {
  glass: new THREE.MeshStandardMaterial({ color: 0xdaf0f8, transparent: true, opacity: 0.16, roughness: 0.12, metalness: 0.25, side: THREE.DoubleSide, depthWrite: false }),
  mesh: new THREE.MeshLambertMaterial({ color: 0x12201a, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }),
  post: new THREE.MeshLambertMaterial({ color: 0x0d1612, flatShading: true }),
  mast: new THREE.MeshLambertMaterial({ color: 0x8cc63f, flatShading: true }),
  net: new THREE.MeshLambertMaterial({ color: 0x101814 }),
  side: new THREE.MeshLambertMaterial({ color: 0x16211c, flatShading: true }),
  trunk: new THREE.MeshLambertMaterial({ color: 0x7a5c3a, flatShading: true }),
  crown: new THREE.MeshLambertMaterial({ color: 0x276e3e, flatShading: true }),
  para: new THREE.MeshLambertMaterial({ color: 0x24406d, flatShading: true }),
  orange: new THREE.MeshBasicMaterial({ color: 0xf76114 }),
};
const G = {
  post: new THREE.BoxGeometry(0.34, WALL, 0.34),
  trunk: new THREE.CylinderGeometry(0.22, 0.42, 1, 6),
  crown: new THREE.IcosahedronGeometry(1, 0),
  paraTop: new THREE.ConeGeometry(2.6, 1.15, 8),
  pole: new THREE.CylinderGeometry(0.08, 0.08, 3.2, 5),
};

function Panel({ w, h, pos, ry = 0, mat }: { w: number; h: number; pos: [number, number, number]; ry?: number; mat: THREE.Material }) {
  return <mesh position={pos} rotation-y={ry} material={mat}><planeGeometry args={[w, h]} /></mesh>;
}

function Court({ c, state, hovered, shadows }: { c: CourtPlace; state: LabelState; hovered: boolean; shadows: boolean }) {
  const grp = useRef<THREE.Group>(null);
  const label = useRef<THREE.Sprite>(null);
  const lampMat = useMemo(() => new THREE.MeshBasicMaterial({ color: 0xfff2d8 }), []);
  const floorMats = useMemo(() => {
    const top = new THREE.MeshLambertMaterial({ map: courtTexture(SURFACE_COLOR[c.surface]) });
    return [M.side, M.side, top, M.side, M.side, M.side];
  }, [c.surface]);
  const labelMat = useMemo(() => new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, transparent: true }), []);
  labelMat.map = numberTexture(c.n, state);
  labelMat.needsUpdate = true;
  const camera = useThree((s) => s.camera);
  const showLabels = useStore((s) => s.showLabels);

  useFrame((_, dt) => {
    const g = grp.current, l = label.current;
    if (!g || !l) return;
    const k = 1 - Math.pow(0.004, dt);
    const lift = state === 'selected' ? 2.4 : hovered && state !== 'taken' ? 1.0 : 0;
    g.position.y += (0.25 + lift - g.position.y) * k;
    // taken courts sit back: darker floor, lamp off
    const dim = state === 'taken' ? 0.45 : 1;
    (floorMats[2] as THREE.MeshLambertMaterial).color.setScalar(THREE.MathUtils.lerp((floorMats[2] as THREE.MeshLambertMaterial).color.r, dim, k));
    lampMat.color.set(state === 'taken' ? 0x3a3a32 : 0xfff2d8);
    // numbers hold their on-screen size as the camera moves
    const dist = camera.position.distanceTo(g.position);
    const s = (state === 'selected' ? 3.2 : hovered ? 2.8 : 2.4) * THREE.MathUtils.clamp(dist / 42, 0.5, 2.4);
    l.scale.x += (s - l.scale.x) * k; l.scale.y = l.scale.x;
    l.visible = showLabels;
  });

  const { w, h } = c;
  return (
    <group ref={grp} position={[c.x, 0.25, c.z]} rotation-y={c.rotY} userData={{ n: c.n }}>
      <mesh material={floorMats} castShadow={shadows} receiveShadow={shadows}><boxGeometry args={[w, 0.5, h]} /></mesh>
      <Panel w={w} h={WALL} pos={[0, WALL / 2, -h / 2]} mat={M.glass} />
      <Panel w={w} h={WALL} pos={[0, WALL / 2, h / 2]} mat={M.glass} />
      <Panel w={h} h={WALL * 0.72} pos={[-w / 2, WALL * 0.36, 0]} ry={Math.PI / 2} mat={M.glass} />
      <Panel w={h} h={WALL * 0.72} pos={[w / 2, WALL * 0.36, 0]} ry={Math.PI / 2} mat={M.glass} />
      <Panel w={h} h={WALL * 0.28} pos={[-w / 2, WALL * 0.86, 0]} ry={Math.PI / 2} mat={M.mesh} />
      <Panel w={h} h={WALL * 0.28} pos={[w / 2, WALL * 0.86, 0]} ry={Math.PI / 2} mat={M.mesh} />
      {[[-w / 2, -h / 2], [w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2], [-w / 2, 0], [w / 2, 0]].map(([px, pz], i) => (
        <mesh key={i} geometry={G.post} material={M.post} position={[px, WALL / 2, pz]} castShadow={shadows} />
      ))}
      <mesh material={M.net} position={[0, 0.72, 0]} castShadow={shadows}><boxGeometry args={[w, 0.92, 0.12]} /></mesh>
      <mesh material={M.mast} position={[w / 2 + 0.8, 4.2, 0]}><cylinderGeometry args={[0.16, 0.22, 8.5, 6]} /></mesh>
      <mesh material={lampMat} position={[w / 2 + 0.8, 8.4, 0]}><boxGeometry args={[1.5, 0.5, 0.8]} /></mesh>
      {(state === 'selected' || (hovered && state !== 'taken')) && (
        <group position-y={0.3}>
          {[[0, -h / 2 - 0.6, w + 1.6, 0.35], [0, h / 2 + 0.6, w + 1.6, 0.35], [-w / 2 - 0.6, 0, 0.35, h + 1.6], [w / 2 + 0.6, 0, 0.35, h + 1.6]].map(([x, z, bw, bd], i) => (
            <mesh key={i} position={[x, 0, z]}><boxGeometry args={[bw, 0.12, bd]} /><meshBasicMaterial color={state === 'selected' ? 0xf76114 : 0xecefe2} transparent opacity={state === 'selected' ? 1 : 0.6} /></mesh>
          ))}
        </group>
      )}
      <sprite ref={label} material={labelMat} position={[0, 6.2, 0]} renderOrder={10} scale={[3.3, 3.3, 1]} />
    </group>
  );
}

function Restaurant({ shadows }: { shadows: boolean }) {
  const g = MAP_2D.restaurant;
  const w = su(g.w), dpt = su(g.h), H = 6.2;
  const sign = useMemo(() => signTexture('La Bolea'), []);
  return (
    <group position={[sx(g.x), 0, sz(g.y)]} rotation-y={deg(-g.r)}>
      <mesh position-y={H / 2} castShadow={shadows} receiveShadow={shadows}><boxGeometry args={[w, H, dpt]} /><meshLambertMaterial color={0xf0e4cc} flatShading /></mesh>
      <mesh position-y={H + 0.3} castShadow={shadows}><boxGeometry args={[w * 1.06, 0.6, dpt * 1.04]} /><meshLambertMaterial color={0xc05f37} flatShading /></mesh>
      {[1, -1].map((side) => (
        <mesh key={side} position={[side * (w / 2 + 0.03), H * 0.46, 0]} rotation-y={side * Math.PI / 2}><planeGeometry args={[dpt * 0.84, H * 0.46]} /><meshBasicMaterial color={0xffc67d} /></mesh>
      ))}
      <mesh position={[w / 2 + 0.06, H * 0.8, 0]} rotation-y={Math.PI / 2}><planeGeometry args={[dpt * 0.62, dpt * 0.155]} /><meshBasicMaterial map={sign} transparent /></mesh>
      <mesh position={[w / 2 + 1.4, 0.12, 0]} receiveShadow={shadows}><boxGeometry args={[2.6, 0.25, dpt]} /><meshLambertMaterial color={0x8a6e50} flatShading /></mesh>
      {Array.from({ length: 7 }, (_, i) => i - 3).map((i) => (
        <mesh key={i} position={[w / 2 + 1.4, 3.5, i * (dpt / 7.5)]} castShadow={shadows}><boxGeometry args={[2.6, 0.14, 0.34]} /><meshLambertMaterial color={0x7a6145} flatShading /></mesh>
      ))}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([ax, az], i) => (
        <mesh key={i} position={[w / 2 + 1.4 + ax * 1.15, 1.75, az * dpt * 0.46]} castShadow={shadows}><boxGeometry args={[0.26, 3.5, 0.26]} /><meshLambertMaterial color={0x54422f} flatShading /></mesh>
      ))}
    </group>
  );
}

function Restroom({ shadows }: { shadows: boolean }) {
  const g = MAP_2D.restroom;
  const w = su(g.w), dpt = su(g.h), H = 3.1;
  return (
    <group position={[sx(g.x), 0, sz(g.y)]} rotation-y={deg(-g.r)}>
      <mesh position-y={H / 2} castShadow={shadows} receiveShadow={shadows}><boxGeometry args={[w, H, dpt]} /><meshLambertMaterial color={0xe2dccd} flatShading /></mesh>
      <mesh position-y={H + 0.16}><boxGeometry args={[w * 1.1, 0.32, dpt * 1.1]} /><meshLambertMaterial color={0xa2603f} flatShading /></mesh>
    </group>
  );
}

function Palm({ x, z, h, shadows }: { x: number; z: number; h: number; shadows: boolean }) {
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={G.trunk} material={M.trunk} scale-y={h} position-y={h / 2} castShadow={shadows} />
      <mesh geometry={G.crown} material={M.crown} scale={[2.8, 1.1, 2.8]} position-y={h} rotation-y={h} castShadow={shadows} />
    </group>
  );
}

function Grounds({ light }: { light: boolean }) {
  const ground = useMemo(() => {
    const geo = new THREE.PlaneGeometry(760, 760, 24, 24);
    const pos = geo.attributes.position;
    let s = 7;
    const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, (rnd() - 0.5) * 1.6);
    geo.computeVertexNormals();
    return geo;
  }, []);
  const palms = useMemo(() => {
    let seed = 11;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const ring = light ? 18 : 30;
    const out: { x: number; z: number; h: number; shadow: boolean }[] = [];
    for (let i = 0; i < ring; i++) {
      const a = (i / ring) * Math.PI * 2, r = SITE * (0.58 + rnd() * 0.22);
      out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, h: 7 + rnd() * 7, shadow: false });
    }
    [[0.52, 0.4], [0.58, 0.63], [0.44, 0.66], [0.3, 0.44], [0.7, 0.42], [0.26, 0.66], [0.62, 0.3]]
      .forEach(([px, pz]) => out.push({ x: sx(px), z: sz(pz), h: 7 + rnd() * 4, shadow: true }));
    return out;
  }, [light]);
  const sky = useMemo(() => skyTexture(), []);
  const ring = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => { if (ring.current) ring.current.rotation.z += dt * 0.7; });
  const ent = MAP_2D.entrance;

  return (
    <>
      <mesh renderOrder={-2}><sphereGeometry args={[540, 28, 18]} /><meshBasicMaterial map={sky} side={THREE.BackSide} fog={false} depthWrite={false} /></mesh>
      <mesh geometry={ground} rotation-x={-Math.PI / 2} receiveShadow={!light}><meshLambertMaterial color={0x2b6330} flatShading /></mesh>
      {palms.map((p, i) => <Palm key={i} x={p.x} z={p.z} h={p.h} shadows={p.shadow && !light} />)}
      {[[0.5, 0.42], [0.545, 0.47], [0.6, 0.6], [0.425, 0.645], [0.555, 0.655], [0.315, 0.405], [0.6, 0.355], [0.665, 0.675]].map(([px, pz], i) => (
        <group key={i} position={[sx(px), 0, sz(pz)]}>
          <mesh geometry={G.pole} material={M.post} position-y={1.6} />
          <mesh geometry={G.paraTop} material={M.para} position-y={3.55} castShadow={!light} />
        </group>
      ))}
      <group position={[sx(ent.x), 0, sz(ent.y)]}>
        <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.18} material={M.orange}><torusGeometry args={[2.4, 0.16, 8, 32]} /></mesh>
        <mesh position-y={9}><cylinderGeometry args={[0.5, 0.5, 18, 12, 1, true]} /><meshBasicMaterial color={0xf76114} transparent opacity={0.12} side={THREE.DoubleSide} depthWrite={false} /></mesh>
      </group>
    </>
  );
}

export function ClubModel({ light }: { light: boolean }) {
  const { freeCourts, selectedCourt, hoverCourt, setHoverCourt, requestPick } = useStore();
  const shadows = !light;
  const stateOf = (n: number): LabelState =>
    n === selectedCourt ? 'selected' : freeCourts ? (freeCourts.includes(n) ? 'free' : 'taken') : 'idle';

  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    let o: THREE.Object3D | null = e.object;
    while (o && o.userData.n === undefined) o = o.parent;
    const n = o?.userData.n as number | undefined;
    setHoverCourt(n ?? null);
    document.body.style.cursor = n ? 'pointer' : '';
  };
  const out = () => { setHoverCourt(null); document.body.style.cursor = ''; };
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    let o: THREE.Object3D | null = e.object;
    while (o && o.userData.n === undefined) o = o.parent;
    if (o) requestPick(o.userData.n as number);
  };

  return (
    <>
      <hemisphereLight args={[0xb9c8ff, 0x2a4a2a, 1.05]} />
      <directionalLight
        position={[-78, 92, -62]} intensity={2.5} color={0xffb27a} castShadow={shadows}
        shadow-mapSize={[1024, 1024]} shadow-bias={-0.0007}
        shadow-camera-left={-110} shadow-camera-right={110} shadow-camera-top={110} shadow-camera-bottom={-110}
        shadow-camera-near={10} shadow-camera-far={330}
      />
      <directionalLight position={[70, 44, 80]} intensity={1} color={0x7ab8e8} />
      <Grounds light={light} />
      <Restaurant shadows={shadows} />
      <Restroom shadows={shadows} />
      <group onPointerOver={over} onPointerOut={out} onClick={click}>
        {COURT_PLACES.map((c) => <Court key={c.n} c={c} state={stateOf(c.n)} hovered={hoverCourt === c.n} shadows={shadows} />)}
      </group>
    </>
  );
}
