/* The club as an architect's model: one quiet tone, soft shadow, no scenery that competes with the choice.
   This is the court selector on /reservar. Drag turns it; every angle frames all nine courts. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../../app/store';
import { MAP_2D } from '../../content/courts';
import { prefersReducedMotion } from '../../ui/motion';
import { COURT_PLACES, type CourtPlace } from './layout';
import { planCourtTexture, planNumber, planWord } from './textures';

const PLAN = { page: '#ffffff', court: '#3f6653', hover: '#54806b', taken: '#b9b8a6', on: '#c4562b', line: 'rgba(255,255,255,.8)', ink: '#ffffff', inkTaken: '#5f6053', build: '#dfd8ca', slat: '#a68260', palm: '#6d8767', trunk: '#b39a78', rail: '#24382e', railO: 0.42, word: '#4d5a50' } as const;
type Look = typeof PLAN;

const WALL_H = 2.8;
const glass = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });

type Mode = 'idle' | 'hover' | 'taken' | 'on';

function PlanCourt({ c, mode, look }: { c: CourtPlace; mode: Mode; look: Look }) {
  const base = mode === 'on' ? look.on : mode === 'taken' ? look.taken : mode === 'hover' ? look.hover : look.court;
  const label = useRef<THREE.Sprite>(null);
  const mats = useMemo(() => {
    const side = new THREE.MeshLambertMaterial({ color: base });
    const top = new THREE.MeshLambertMaterial({ map: planCourtTexture(base, mode === 'taken' ? 'rgba(255,255,255,.28)' : look.line) });
    return [side, side, top, side, side, side];
  }, [base, mode, look]);
  const rail = useMemo(() => new THREE.MeshBasicMaterial({ color: look.rail, transparent: true, opacity: mode === 'taken' ? look.railO * 0.4 : look.railO }), [look, mode]);
  const num = useMemo(() => new THREE.SpriteMaterial({ map: planNumber(c.n, mode === 'taken' ? look.inkTaken : look.ink), transparent: true, depthTest: false }), [c.n, mode, look]);
  const { camera, size } = useThree();
  useFrame(() => {
    const px = THREE.MathUtils.clamp(size.height * 0.085, 25, 34);
    const s = (px * camera.position.distanceTo(label.current!.getWorldPosition(new THREE.Vector3())) * 2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2))) / size.height;
    label.current!.scale.set(s, s, 1);
  });
  const { w, h } = c;
  return (
    <group position={[c.x, 0, c.z]} userData={{ n: c.n }}>
      {/* a generous target: easy to tap on a phone */}
      <mesh position-y={1.5}><boxGeometry args={[w + 4, 3, h + 3]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh>
      <mesh position-y={0.3} material={mats} castShadow><boxGeometry args={[w, 0.6, h]} /></mesh>
      {([[0, -h / 2, w, 0], [0, h / 2, w, 0], [-w / 2, 0, h, 1], [w / 2, 0, h, 1]] as const).map(([x, z, len, side], i) => (
        <group key={i} position={[x, 0.6, z]} rotation-y={side ? Math.PI / 2 : 0}>
          <mesh material={glass} position-y={WALL_H / 2}><planeGeometry args={[len, WALL_H]} /></mesh>
          <mesh material={rail} position-y={WALL_H}><boxGeometry args={[len, 0.14, 0.14]} /></mesh>
        </group>
      ))}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b], i) => <mesh key={i} material={rail} position={[(a * w) / 2, 0.6 + WALL_H / 2, (b * h) / 2]}><boxGeometry args={[0.14, WALL_H, 0.14]} /></mesh>)}
      <mesh material={rail} position-y={1.2}><boxGeometry args={[w, 0.9, 0.08]} /></mesh>
      <sprite ref={label} material={num} position={[0, 1.4, h * 0.23]} renderOrder={5} />
    </group>
  );
}

function Word({ text, at, look, h = 17, pill }: { pill?: boolean; text: string; at: [number, number, number]; look: Look; h?: number }) {
  const ref = useRef<THREE.Sprite>(null);
  const { map, ratio } = useMemo(() => planWord(text, look.word, pill ? look.page : undefined), [text, look, pill]);
  const { camera, size } = useThree();
  useFrame(() => {
    const s = (h * camera.position.length() * 2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2))) / size.height;
    ref.current!.scale.set(s * ratio, s, 1);
  });
  return <sprite ref={ref} position={at} renderOrder={6}><spriteMaterial map={map} transparent depthTest={false} /></sprite>;
}

/* Slim palms, as in the club: a bent trunk line and nine arching leaves each. */
const PALMS: [number, number, number][] = [[-45, -32, 1.05], [-52, -21, 0.95], [2, 2, 1.05], [-5, 5, 0.85], [7, -6, 0.9], [-46, 12.5, 0.8], [-27, 13, 0.8], [27, -5, 0.95], [27, 22, 0.9], [-9, 34, 0.95]];
const LEAVES = 9;
function leaf() {
  const v: number[] = [], ix: number[] = [], n = 5;
  for (let i = 0; i <= n; i++) { const t = i / n, x = t * 3.4, y = 0.9 * Math.sin(t * 2.3) - t * t * 1.5, w = 0.42 * Math.sin(Math.PI * (0.12 + t * 0.86)); v.push(x, y, -w, x, y, w); if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}
function Palms({ look }: { look: Look }) {
  const leaves = useRef<THREE.InstancedMesh>(null), trunks = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(leaf, []);
  useEffect(() => {
    const o = new THREE.Object3D();
    PALMS.forEach(([x, z, s], i) => {
      const H = 6 * s;
      o.position.set(x, H / 2, z); o.rotation.set(0, 0, 0); o.scale.set(s, H, s); o.updateMatrix(); trunks.current!.setMatrixAt(i, o.matrix);
      for (let k = 0; k < LEAVES; k++) { o.position.set(x, H, z); o.rotation.set(0, (k / LEAVES) * Math.PI * 2 + i, 0); o.scale.setScalar(0.85 * s * (k % 2 ? 0.86 : 1)); o.updateMatrix(); leaves.current!.setMatrixAt(i * LEAVES + k, o.matrix); }
    });
    leaves.current!.instanceMatrix.needsUpdate = true; trunks.current!.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <>
      <instancedMesh ref={trunks} args={[undefined, undefined, PALMS.length]} castShadow frustumCulled={false}><cylinderGeometry args={[0.14, 0.24, 1, 6]} /><meshLambertMaterial color={look.trunk} /></instancedMesh>
      <instancedMesh ref={leaves} args={[geo, undefined, PALMS.length * LEAVES]} castShadow frustumCulled={false}><meshLambertMaterial color={look.palm} side={THREE.DoubleSide} /></instancedMesh>
    </>
  );
}

/** Keeps every court in frame at any angle: the box around the club, seen from the camera, sets target and distance. */
const EDGE = COURT_PLACES.flatMap((c) => [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [0, 3.5].map((y) => new THREE.Vector3(c.x + (a * c.w) / 2, y, c.z + (b * c.h) / 2)))));
const FOV = 14;

function PlanRig() {
  const { gl, size } = useThree();
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const orbit = useRef({ yaw: -0.32, to: -0.32 });
  useEffect(() => {
    camera.clearViewOffset(); camera.fov = FOV; camera.near = 10; camera.far = 2000; camera.updateProjectionMatrix();
  }, [camera, size]);
  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = 'pan-y'; // a finger still scrolls the page
    let x: number | null = null;
    const down = (e: PointerEvent) => { x = e.clientX; };
    const move = (e: PointerEvent) => { if (x === null) return; orbit.current.to -= (e.clientX - x) * 0.006; x = e.clientX; };
    const up = () => { x = null; };
    el.addEventListener('pointerdown', down); addEventListener('pointermove', move, { passive: true });
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    return () => { el.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  }, [gl]);
  const t = useMemo(() => ({ out: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3(), at: new THREE.Vector3() }), []);
  useFrame((_, dt) => {
    const o = orbit.current;
    o.yaw += (o.to - o.yaw) * (prefersReducedMotion() ? 1 : 1 - Math.pow(0.002, Math.min(dt, 0.1)));
    const pitch = 0.98;
    t.out.set(Math.sin(o.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(o.yaw) * Math.cos(pitch));
    t.r.set(0, 1, 0).cross(t.out).normalize(); t.u.copy(t.out).cross(t.r);
    let r0 = 1e9, r1 = -1e9, u0 = 1e9, u1 = -1e9, d1 = -1e9;
    for (const p of EDGE) { const r = p.dot(t.r), u = p.dot(t.u); r0 = Math.min(r0, r); r1 = Math.max(r1, r); u0 = Math.min(u0, u); u1 = Math.max(u1, u); d1 = Math.max(d1, p.dot(t.out)); }
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const dist = Math.max((r1 - r0) / 2 / (tan * (size.width / size.height)), (u1 - u0) / 2 / tan) * 1.07 + d1;
    t.at.set(0, 0, 0).addScaledVector(t.r, (r0 + r1) / 2).addScaledVector(t.u, (u0 + u1) / 2);
    camera.position.copy(t.at).addScaledVector(t.out, dist);
    camera.lookAt(t.at);
  });
  return null;
}

export function ClubPlan() {
  const look = PLAN;
  const gl = useThree((s) => s.gl);
  useEffect(() => { gl.setClearAlpha(0); return () => gl.setClearAlpha(1); }, [gl]);
  const { freeCourts, selectedCourt, hoverCourt, setHoverCourt, requestPick } = useStore();
  const modeOf = (n: number): Mode => (n === selectedCourt ? 'on' : freeCourts && !freeCourts.includes(n) ? 'taken' : n === hoverCourt ? 'hover' : 'idle');
  const nOf = (e: ThreeEvent<PointerEvent | MouseEvent>) => { let o: THREE.Object3D | null = e.object; while (o && o.userData.n === undefined) o = o.parent; return (o?.userData.n as number | undefined) ?? null; };
  useEffect(() => () => { setHoverCourt(null); document.body.style.cursor = ''; }, [setHoverCourt]);
  const b = MAP_2D.restaurant, w = MAP_2D.restroom, ent = MAP_2D.entrance;
  return (
    <>
      <hemisphereLight args={[0xffffff, 0xe4dfcc, 2.35]} />
      <directionalLight position={[-60, 110, -30]} intensity={1.35} color={0xfff9f0} castShadow shadow-mapSize={[2048, 2048]} shadow-radius={7} shadow-bias={-0.0006}
        shadow-camera-left={-80} shadow-camera-right={80} shadow-camera-top={80} shadow-camera-bottom={-80} shadow-camera-near={10} shadow-camera-far={300} />
      <mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[600, 600]} /><shadowMaterial opacity={0.2} color={0x2c3a30} /></mesh>
      <Palms look={look} />
      <mesh position={[b.x, 2, b.y]} castShadow><boxGeometry args={[b.w, 4, b.h]} /><meshLambertMaterial color={look.build} /></mesh>
      {/* the timber roof of La Bolea */}
      {Array.from({ length: 13 }, (_, i) => <mesh key={i} position={[b.x, 4.35, b.y - b.h / 2 + 0.8 + i * ((b.h - 1.6) / 12)]} castShadow><boxGeometry args={[b.w + 1.4, 0.35, 0.7]} /><meshLambertMaterial color={look.slat} /></mesh>)}
      <mesh position={[w.x, 1.4, w.y]} castShadow><boxGeometry args={[w.w, 2.8, w.h]} /><meshLambertMaterial color={look.build} /></mesh>
      <Word text="La Bolea" at={[b.x, 5, b.y]} pill look={look} />
      <Word text="Entrada" at={[ent.x + 4, 0.2, ent.y + 2]} look={look} />
      <group
        onPointerOver={(e) => { e.stopPropagation(); setHoverCourt(nOf(e)); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { setHoverCourt(null); document.body.style.cursor = ''; }}
        onClick={(e) => { e.stopPropagation(); const n = nOf(e); if (e.delta <= 6 && n) requestPick(n); }}>
        {COURT_PLACES.map((c) => <PlanCourt key={c.n} c={c} mode={modeOf(c.n)} look={look} />)}
      </group>
      <PlanRig />
    </>
  );
}
