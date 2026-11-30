import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../app/store';
import { MOTION, easeInOut, prefersReducedMotion } from '../ui/motion';
import { STOPS, type Shot } from './shots';

const v = new THREE.Vector3();
/** Portrait screens see less sideways: widen the lens so the court still fits. */
const fovFor = (fov: number, aspect: number) => (aspect < 1 ? Math.min(fov * (1 + (1 - aspect) * 0.9), 80) : fov);

/** Eased flights between stops; long moves lift over the fences. Reduced motion cuts.
    The projection is offset so the subject sits clear of the booking card
    (left of centre on desktop, above it on phones). */
export function CameraRig() {
  const stop = useStore((s) => s.stop);
  const { camera, size } = useThree() as unknown as { camera: THREE.PerspectiveCamera; size: { width: number; height: number } };
  const fly = useRef<{ from: Shot; to: Shot; t0: number; dur: number; lift: number } | null>(null);
  const cur = useRef<Shot | null>(null);
  const look = useRef(new THREE.Vector3());
  const orbit = useRef({ x: 0, y: 0, tx: 0, ty: 0, drag: false, px: 0, py: 0 });

  // subject framing per stop kind
  useEffect(() => {
    const courtish = stop.startsWith('court-') || stop === 'overview' || stop === 'map';
    const phone = size.width < 768;
    if (courtish) {
      if (phone) camera.setViewOffset(size.width, size.height, 0, size.height * 0.16, size.width, size.height);
      else camera.setViewOffset(size.width, size.height, size.width * 0.16, 0, size.width, size.height);
    } else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }, [stop, size, camera]);

  // drag to look around a little
  useEffect(() => {
    const o = orbit.current;
    const down = (e: PointerEvent) => { if ((e.target as HTMLElement).tagName === 'CANVAS') { o.drag = true; o.px = e.clientX; o.py = e.clientY; } };
    const move = (e: PointerEvent) => {
      if (!o.drag) return;
      o.tx = THREE.MathUtils.clamp(o.tx - (e.clientX - o.px) * 0.0022, -0.5, 0.5);
      o.ty = THREE.MathUtils.clamp(o.ty - (e.clientY - o.py) * 0.0016, -0.22, 0.3);
      o.px = e.clientX; o.py = e.clientY;
    };
    const up = () => { o.drag = false; };
    addEventListener('pointerdown', down); addEventListener('pointermove', move, { passive: true }); addEventListener('pointerup', up);
    return () => { removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
  }, []);

  useEffect(() => {
    const to = STOPS[stop];
    if (!to) return;
    orbit.current.tx = orbit.current.ty = 0;
    if (!cur.current || prefersReducedMotion()) {
      cur.current = to; fly.current = null;
      camera.position.fromArray(to.pos); look.current.fromArray(to.target); camera.fov = fovFor(to.fov, camera.aspect); camera.updateProjectionMatrix();
      return;
    }
    const from: Shot = { pos: camera.position.toArray() as Shot['pos'], target: look.current.toArray() as Shot['target'], fov: camera.fov };
    const dist = v.fromArray(to.pos).distanceTo(camera.position);
    const dur = THREE.MathUtils.clamp(0.9 + dist / 60, MOTION.camera.minS, MOTION.camera.maxS);
    fly.current = { from, to, t0: performance.now(), dur: dur * 1000, lift: dist > 25 ? Math.min(dist * 0.18, 18) : 0 };
    cur.current = to;
  }, [stop, camera]);

  useFrame((state, dt) => {
    const f = fly.current;
    if (f) {
      const k = Math.min((performance.now() - f.t0) / f.dur, 1);
      const e = easeInOut(k);
      camera.position.fromArray(f.from.pos).lerp(v.fromArray(f.to.pos), e);
      camera.position.y += Math.sin(Math.PI * e) * f.lift;
      look.current.fromArray(f.from.target).lerp(v.fromArray(f.to.target), e);
      camera.fov = THREE.MathUtils.lerp(f.from.fov, fovFor(f.to.fov, camera.aspect), e);
      camera.updateProjectionMatrix();
      if (k >= 1) fly.current = null;
      camera.lookAt(look.current);
      return;
    }
    const s = cur.current;
    if (!s) return;
    // settled: gentle drift plus whatever the viewer dragged
    const o = orbit.current;
    const kk = 1 - Math.pow(0.002, dt);
    o.x += (o.tx - o.x) * kk; o.y += (o.ty - o.y) * kk;
    const t = state.clock.elapsedTime;
    const reduced = prefersReducedMotion();
    const yaw = o.x + (reduced ? 0 : Math.sin(t * 0.22) * 0.018);
    const pitch = o.y + (reduced ? 0 : Math.sin(t * 0.17 + 1.3) * 0.01);
    const tgt = v.fromArray(s.target);
    const off = new THREE.Vector3().fromArray(s.pos).sub(tgt);
    off.applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
    const right = new THREE.Vector3().crossVectors(off, THREE.Object3D.DEFAULT_UP).normalize();
    off.applyAxisAngle(right, pitch);
    camera.position.copy(tgt).add(off);
    look.current.copy(tgt);
    camera.lookAt(look.current);
  });

  return null;
}
