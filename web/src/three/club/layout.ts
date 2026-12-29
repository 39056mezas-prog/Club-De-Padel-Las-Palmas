/* The club in world metres, built from the satellite-traced plan (content/courts.ts MAP_2D).
   Same coordinates as the booking, so the 3D and the reservation can never disagree. */
import { MAP_2D, courtByN } from '../../content/courts';

export const SITE = 120; // metres across the plan
export const sx = (x: number) => (x - 0.5) * SITE;
export const sz = (y: number) => (y - 0.5) * SITE;
export const su = (v: number) => v * SITE;
export const deg = (d: number) => (d * Math.PI) / 180;

export interface CourtPlace { n: number; x: number; z: number; w: number; h: number; rotY: number; surface: 'glass' | 'clay' | 'solo' }

export const COURT_PLACES: CourtPlace[] = MAP_2D.courts.map((c) => ({
  n: c.n, x: sx(c.x), z: sz(c.y), w: su(c.w), h: su(c.h), rotY: deg(-c.r),
  surface: courtByN(c.n)?.surface ?? 'glass',
}));
export const placeOf = (n: number) => COURT_PLACES.find((c) => c.n === n)!;

export const WALL = 4.2;
