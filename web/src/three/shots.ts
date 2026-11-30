/* Camera stops in the 3D club, in metres (three/club/layout.ts).
   Court stops are computed from each court's place, so moving a court in the plan moves its shot. */
import type { StopId } from '../app/store';
import { COURT_PLACES, sx, sz } from './club/layout';

export interface Shot { pos: [number, number, number]; target: [number, number, number]; fov: number }

/* The arrival: the two main courts in front, La Bolea behind them. */
const ARRIVE: Shot = { pos: [sx(0.8), 8, sz(0.3)], target: [sx(0.42), 4, sz(0.44)], fov: 54 };

/* Every court is framed from the same bearing as the arrival (from the entrance side),
   raised to ~30°, so moving between courts reads as one continuous glide over the club. */
const BEARING = (() => { const dx = ARRIVE.pos[0] - ARRIVE.target[0], dz = ARRIVE.pos[2] - ARRIVE.target[2]; const l = Math.hypot(dx, dz); return [dx / l, dz / l]; })();

function courtShot(n: number): Shot {
  const c = COURT_PLACES.find((p) => p.n === n)!;
  const d = 30 + Math.max(c.w, c.h) * 0.4;
  return { pos: [c.x + BEARING[0] * d, 24, c.z + BEARING[1] * d], target: [c.x, 0.5, c.z], fov: 44 };
}

export const STOPS: Record<string, Shot> = {
  sky: { pos: [70, 95, 140], target: [0, 0, 0], fov: 42 },
  gate: { pos: [sx(0.62), 9, sz(-0.04)], target: [sx(0.56), 5, sz(0.22)], fov: 56 },
  overview: ARRIVE,
  map: { pos: [62, 82, 78], target: [-2, 0, 2], fov: 40 },
  bolea: { pos: [sx(0.368 + 0.3), 13, sz(0.516 + 0.21)], target: [sx(0.368), 4.2, sz(0.516)], fov: 44 },
  ...Object.fromEntries(COURT_PLACES.map((c) => [`court-${c.n}`, courtShot(c.n)])),
};

export const stopFor = (s: StopId): Shot | undefined => STOPS[s];

/** Photo for each court, used where there's no WebGL (poster tier). */
export const COURT_PHOTO: Record<number, string> = {
  1: '/poster/ch4-court1.webp', 2: '/poster/ch4b-court2.webp', 3: '/photo/court3-dusk.webp',
  4: '/photo/clay-dusk.webp', 5: '/poster/ch5b-red.webp', 6: '/photo/clay-dusk.webp',
  7: '/photo/court-dusk.webp', 8: '/photo/court-night.webp', 9: '/photo/court-serve.webp',
};
