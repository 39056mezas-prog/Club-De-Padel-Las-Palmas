/* Camera stops in the Spirula scan of the club.

   The capture (splat_edited.ply, 999k splats) was exported Z-up in arbitrary units.
   capture/scripts/prepare-splat.sh levels it, turns it Y-up and crops floaters; the scene
   scales it to metres with SPLAT_TO_METRES (≈16, measured from the blue court's length).

   Stops are written in SPLAT units (what web/dev/splat-preview.html reports) and converted once.
   Only courts the scan captured get a 3D stop; the rest show the club's own walk-through
   footage of that area until the next capture covers them. */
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
  /* where the walk-in clip hands over: the scan's white-trunked tree, fence on the right and the
     blue court beyond, the same elements the clip's last frame shows (public/video/walkin-end.webp) */
  gate: s([-0.25, 0.08, -0.05], [0.7, 0.04, 0.1], 50),
  /* neutral backdrop for other pages: the same walkway, a step back and wider */
  overview: s([-0.62, 0.09, -0.04], [0.6, 0.05, -0.1], 70),
  bolea: s([-0.62, 0.09, -0.04], [0.6, 0.05, -0.1], 70),
  /* courts the scan captured, framed left of centre so the booking card doesn't cover them */
  'court-1': s([-0.3, 0.075, -0.07], [0.75, 0.0, -0.35], 45),
  'court-2': s([-0.3, 0.065, 0.0], [0.1, 0.0, 0.5], 62),
};

/** Which courts have a live 3D view today. ⚠ Numbers are provisional: confirm with the club. */
export const COURT_STOP: Record<number, StopId | undefined> = { 1: 'court-1', 2: 'court-2' };

/** Real footage for courts the scan doesn't cover yet (from the club's walk-through). */
export const COURT_VIDEO: Record<number, { video: string; poster: string } | undefined> = {
  3: { video: '/video/loop-clay.mp4', poster: '/video/loop-clay.webp' },
  4: { video: '/video/loop-clay.mp4', poster: '/video/loop-clay.webp' },
  5: { video: '/video/loop-clay.mp4', poster: '/video/loop-clay.webp' },
  6: { video: '/video/loop-clay.mp4', poster: '/video/loop-clay.webp' },
  7: { video: '/video/loop-glass.mp4', poster: '/video/loop-glass.webp' },
  8: { video: '/video/loop-glass.mp4', poster: '/video/loop-glass.webp' },
  9: { video: '/video/loop-court.mp4', poster: '/video/loop-court.webp' },
};

/** Stills for the no-WebGL tier and for confirmation backdrops. */
export const COURT_PHOTO: Record<number, string> = {
  1: '/poster/ch4-court1.webp', 2: '/poster/ch4b-court2.webp', 3: '/photo/court3-dusk.webp',
  4: '/photo/clay-dusk.webp', 5: '/poster/ch5b-red.webp', 6: '/photo/clay-dusk.webp',
  7: '/photo/court-dusk.webp', 8: '/photo/court-night.webp', 9: '/photo/court-serve.webp',
};
