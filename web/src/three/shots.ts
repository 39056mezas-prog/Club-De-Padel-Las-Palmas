/* Camera stops in the club world.

   The Spirula capture (splat_edited.ply, 999k splats) was exported Z-up in arbitrary
   units. capture/scripts/prepare-splat.sh levels it, turns it Y-up and crops floaters;
   the scene scales it to metres here with SPLAT_TO_METRES (≈16, measured from the blue
   court's length — refine with /dev/anchors once the drone pass gives GPS scale).

   Every stop is written in SPLAT units (what /dev/anchors reports) and converted once. */
import type { StopId } from '../app/store';

export const SPLAT_TO_METRES = 16;

export const SPLAT_URL = {
  desktop: '/3d/club.sog',       // 970k splats, SH0, ~13.5 MB
  mobile: '/3d/club-mobile.sog', // 437k most visible splats, ~6.2 MB
} as const;

export interface Shot { pos: [number, number, number]; target: [number, number, number]; fov: number }

const s = (pos: [number, number, number], target: [number, number, number], fov = 58): Shot => ({
  pos: pos.map((v) => v * SPLAT_TO_METRES) as Shot['pos'],
  target: target.map((v) => v * SPLAT_TO_METRES) as Shot['target'],
  fov,
});

export const STOPS: Partial<Record<StopId, Shot>> = {
  /* walk-in arrival: on the turf walkway, looking down it towards the blue court */
  entrance: s([-0.55, 0.075, -0.06], [0.6, 0.05, -0.08], 64),
  /* neutral backdrop for other pages: the same walkway, a step back and wider */
  overview: s([-0.62, 0.09, -0.04], [0.6, 0.05, -0.1], 70),
  bolea: s([-0.62, 0.09, -0.04], [0.6, 0.05, -0.1], 70),
  /* court stops — only the courts the walk-through actually captured.
     Framed so the court sits left of centre, clear of the booking card. */
  'court-1': s([-0.3, 0.075, -0.07], [0.75, 0.0, -0.35], 45),
  'court-2': s([-0.3, 0.065, 0.0], [0.1, 0.0, 0.5], 62),
};

/** Which courts have a live 3D view today. The rest show their photo until the next capture.
    ⚠ Court numbers are provisional: confirm in /dev/anchors with the club. */
export const COURT_STOP: Record<number, StopId | undefined> = { 1: 'court-1', 2: 'court-2' };

export const COURT_PHOTO: Record<number, string> = {
  1: '/poster/ch4-court1.webp', 2: '/poster/ch4b-court2.webp', 3: '/photo/clay-dusk.webp',
  4: '/poster/ch5b-red.webp', 5: '/photo/clay-dusk.webp', 6: '/poster/ch5b-red.webp',
  7: '/photo/court-dusk.webp', 8: '/photo/court-night.webp', 9: '/photo/court-serve.webp',
};
