import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../app/store';
import { MOTION, easeInOut, prefersReducedMotion } from '../ui/motion';
import { STOPS, type Shot } from './shots';

const v = new THREE.Vector3();
const off = new THREE.Vector3();
const right = new THREE.Vector3();
const isMap = (s: string) => s === 'map' || s.startsWith('court-');

/** Eased flights between stops. On the map the visitor can turn the club all the way round
    (drag) and zoom (wheel or pinch); elsewhere it only drifts. Reduced motion cuts.
    The view is shifted so the club sits clear of the title and the booking panel. */
export function CameraRig() {
  const stop = useStore((s) => s.stop);
  const { camera, size, gl } = useThree() as unknown as { camera: THREE.PerspectiveCamera; size: { width: number; height: number }; gl: THREE.WebGLRenderer };
  const fly = useRef<{ from: Shot; to: Shot; t0: number; dur: number } | null>(null);
  const cur = useRef<Shot | null>(null);
  const look = useRef(new THREE.Vector3());
  const orbit = useRef({ x: 0, y: 0, z: 1, tx: 0, ty: 0, tz: 1 });

  useEffect(() => {
    const phone = size.width < 768;
    const picked = stop.startsWith('court-');
    if (isMap(stop) && phone) camera.setViewOffset(size.width, size.height, 0, size.height * (picked ? 0.24 : 0), size.width, size.height);
    else if (isMap(stop)) camera.setViewOffset(size.width, size.height, size.width * 0.02, 0, size.width, size.height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }, [stop, size, camera]);

  useEffect(() => {
    const el = gl.domElement;
    const o = orbit.current;
    const pts = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const zoom = (k: number) => { o.tz = THREE.MathUtils.clamp(o.tz * k, 0.55, 1.35); };
    const down = (e: PointerEvent) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch = 0; };
    const move = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      const map = isMap(useStore.getState().stop);
      if (pts.size === 2 && map) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) zoom(pinch / d);
        pinch = d;
        return;
      }
      o.tx -= dx * 0.005;
      o.ty = THREE.MathUtils.clamp(o.ty + dy * 0.003, map ? -0.5 : -0.1, map ? 0.55 : 0.2);
      if (!map) o.tx = THREE.MathUtils.clamp(o.tx, -0.8, 0.8);
    };
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); pinch = 0; };
    const wheel = (e: WheelEvent) => { if (isMap(useStore.getState().stop)) { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0008)); } };
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', down); addEventListener('pointermove', move, { passive: true });
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', down); removeEventListener('pointermove', move);
      removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
    };
  }, [gl]);

  useEffect(() => {
    const to = STOPS[stop];
    if (!to) return;
    const o = orbit.current;
    // keep the visitor's own angle while they go from court to court
    const keep = !!cur.current && isMap(stop) && Object.entries(STOPS).some(([k, s]) => s === cur.current && isMap(k));
    if (!keep) { o.tx = o.ty = 0; o.tz = 1; o.x = o.y = 0; o.z = 1; }
    if (!cur.current || prefersReducedMotion()) {
      cur.current = to; fly.current = null;
      return;
    }
    const base = fly.current ? mix(fly.current) : cur.current;
    fly.current = { from: base, to, t0: performance.now(), dur: (keep ? MOTION.camera.minS : MOTION.camera.maxS) * 1000 };
    cur.current = to;
  }, [stop]);

  useFrame((state, dt) => {
    let s = cur.current;
    if (!s) return;
    if (fly.current) {
      s = mix(fly.current);
      if (performance.now() - fly.current.t0 >= fly.current.dur) fly.current = null;
    }
    const o = orbit.current;
    const k = 1 - Math.pow(0.0008, Math.min(dt, 0.1));
    o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; o.z += (o.tz - o.z) * k;
    const drift = prefersReducedMotion() ? 0 : Math.sin(state.clock.elapsedTime * 0.2) * 0.03;
    look.current.fromArray(s.target);
    off.fromArray(s.pos).sub(look.current);
    // a phone is narrow: step back so all nine courts stay in view
    const aspect = size.width / size.height;
    off.multiplyScalar(o.z * (isMap(stop) && aspect < 1.35 ? Math.min(1.35 / aspect, 2.1) * 0.86 : 1));
    off.applyAxisAngle(THREE.Object3D.DEFAULT_UP, o.x + drift);
    right.crossVectors(THREE.Object3D.DEFAULT_UP, off).normalize();
    off.applyAxisAngle(right, -o.y);
    camera.position.copy(look.current).add(off);
    if (camera.fov !== s.fov) { camera.fov = s.fov; camera.updateProjectionMatrix(); }
    camera.lookAt(look.current);
  });

  return null;
}

function mix(f: { from: Shot; to: Shot; t0: number; dur: number }): Shot {
  const e = easeInOut(Math.min((performance.now() - f.t0) / f.dur, 1));
  return {
    pos: v.fromArray(f.from.pos).lerp(off.fromArray(f.to.pos), e).toArray() as Shot['pos'],
    target: v.fromArray(f.from.target).lerp(off.fromArray(f.to.target), e).toArray() as Shot['target'],
    fov: THREE.MathUtils.lerp(f.from.fov, f.to.fov, e),
  };
}
