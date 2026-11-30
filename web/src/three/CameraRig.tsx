import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../app/store';
import { MOTION, easeInOut, prefersReducedMotion } from '../ui/motion';
import { STOPS, type Shot } from './shots';

const v = new THREE.Vector3();

/** Eased flights between named stops. Long moves lift over the fences (arc);
    reduced motion cuts instead. A small pointer parallax keeps the view alive. */
export function CameraRig() {
  const stop = useStore((s) => s.stop);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const fly = useRef<{ from: Shot; to: Shot; t0: number; dur: number; lift: number } | null>(null);
  const cur = useRef<Shot | null>(null);
  const look = useRef(new THREE.Vector3());
  const pointer = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const onMove = (e: PointerEvent) => { pointer.current.x = e.clientX / innerWidth - 0.5; pointer.current.y = e.clientY / innerHeight - 0.5; };
    addEventListener('pointermove', onMove, { passive: true });
    return () => removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    const to = STOPS[stop];
    if (!to) return;
    if (!cur.current || prefersReducedMotion()) {
      cur.current = to; fly.current = null;
      camera.position.fromArray(to.pos); look.current.fromArray(to.target); camera.fov = to.fov; camera.updateProjectionMatrix();
      return;
    }
    const from: Shot = { pos: camera.position.toArray() as Shot['pos'], target: look.current.toArray() as Shot['target'], fov: camera.fov };
    const dist = v.fromArray(to.pos).distanceTo(camera.position);
    const dur = THREE.MathUtils.clamp(0.9 + dist / 12, MOTION.camera.minS, MOTION.camera.maxS);
    fly.current = { from, to, t0: performance.now(), dur: dur * 1000, lift: dist > 8 ? Math.min(dist * 0.25, 6) : 0 };
    cur.current = to;
  }, [stop, camera]);

  useFrame((state) => {
    const f = fly.current;
    if (f) {
      const k = Math.min((performance.now() - f.t0) / f.dur, 1);
      const e = easeInOut(k);
      camera.position.fromArray(f.from.pos).lerp(v.fromArray(f.to.pos), e);
      camera.position.y += Math.sin(Math.PI * e) * f.lift;
      look.current.fromArray(f.from.target).lerp(v.fromArray(f.to.target), e);
      camera.fov = THREE.MathUtils.lerp(f.from.fov, f.to.fov, e);
      camera.updateProjectionMatrix();
      if (k >= 1) fly.current = null;
    } else if (cur.current) {
      // idle: gentle drift + pointer parallax around the stop
      const t = state.clock.elapsedTime;
      const p = pointer.current;
      camera.position.fromArray(cur.current.pos);
      camera.position.x += Math.sin(t * 0.18) * 0.05;
      camera.position.y += Math.sin(t * 0.23) * 0.02;
      look.current.fromArray(cur.current.target);
      look.current.x += p.x * 0.45; look.current.y -= p.y * 0.25;
    }
    camera.lookAt(look.current);
  });

  return null;
}
