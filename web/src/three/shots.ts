/* Camera stops in the 3D club, in metres (three/club/layout.ts).
   Court stops are computed from each court's place, so moving a court in the plan moves its shot. */
import type { StopId } from '../app/store';
import { COURT_PLACES } from './club/layout';

export interface Shot { pos: [number, number, number]; target: [number, number, number]; fov: number }

/** Every map view looks from the same side of the club, so moves read as one glide. */
const YAW = 23; // degrees from due south, towards the west
function from(target: Shot['target'], dist: number, pitch: number, fov: number, yaw = YAW): Shot {
  const a = (yaw * Math.PI) / 180, e = (pitch * Math.PI) / 180;
  return {
    target, fov,
    pos: [target[0] - Math.sin(a) * Math.cos(e) * dist, target[1] + Math.sin(e) * dist, target[2] + Math.cos(a) * Math.cos(e) * dist],
  };
}

const courtShot = (n: number): Shot => {
  const c = COURT_PLACES.find((p) => p.n === n)!;
  return from([c.x * 0.02 - 16, 0, c.z * 0.02 + 20], 107, 52, 40); // leans towards the court, all nine stay in view
};

export const STOPS: Record<StopId, Shot> = {
  sky: from([0, 0, 0], 170, 40, 40),
  map: from([-16, 0, 20], 108, 52, 40),
  gallery: from([0, 13, -20], 78, 9, 52, 10),
  bolea: from([-37, 4, -4], 48, 24, 44, -60),
  ...(Object.fromEntries(COURT_PLACES.map((c) => [`court-${c.n}`, courtShot(c.n)])) as Record<`court-${number}`, Shot>),
};

export const stopFor = (s: StopId): Shot | undefined => STOPS[s];

/** A real photo for each court: the "Llegaste" card and devices without WebGL. */
/** The part of each photo to keep in a tall crop: palms, sky and court, never an advert. */
export const PHOTO_POS: Record<string, string> = { '/photo/clay-dusk.webp': '100% 50%', '/photo/court3-dusk.webp': '100% 50%', '/photo/court-dusk.webp': '0% 50%', '/poster/ch4b-court2.webp': '12% 50%' };
export const COURT_PHOTO: Record<number, string> = {
  1: '/photo/court-dusk.webp', 2: '/poster/ch4b-court2.webp', 3: '/photo/court3-dusk.webp',
  4: '/photo/clay-dusk.webp', 5: '/photo/clay-dusk.webp', 6: '/photo/clay-dusk.webp',
  7: '/photo/court-dusk.webp', 8: '/photo/court-night.webp', 9: '/photo/court-serve.webp',
};
