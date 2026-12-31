/* Courts — ported from legacy js/data.js. Everything the club edits
   day-to-day about a court lives here. The 3D club is built from MAP_2D below. */

/** Paint of the floor in the 3D club, nothing more: all courts are the same, except the 1v1. */
export type Floor = 'blue' | 'red' | 'lime';

export interface Court {
  n: number;
  id: string;          // matches club_courts.id in mock / Supabase seed
  name: { es: string; en: string };
  meta: { es: string; en: string };
  floor: Floor;
  singles: boolean;
  /** Walking order from the hallway: lower = nearer. Used to pick "la más próxima". */
  walkOrder: number;
}

export const COURTS: Court[] = [
  { n: 1, id: 'c1', name: { es: 'Cancha 1', en: 'Court 1' }, meta: { es: 'Chevrolet', en: 'Chevrolet' }, floor: 'blue', singles: false, walkOrder: 1 },
  { n: 2, id: 'c2', name: { es: 'Cancha 2', en: 'Court 2' }, meta: { es: 'Central', en: 'Centre' }, floor: 'blue', singles: false, walkOrder: 2 },
  { n: 3, id: 'c3', name: { es: 'Cancha 3', en: 'Court 3' }, meta: { es: 'Junto al restaurante', en: 'Beside the restaurant' }, floor: 'red', singles: false, walkOrder: 3 },
  { n: 4, id: 'c4', name: { es: 'Cancha 4', en: 'Court 4' }, meta: { es: 'Bloque sur', en: 'South block' }, floor: 'red', singles: false, walkOrder: 5 },
  { n: 5, id: 'c5', name: { es: 'Cancha 5', en: 'Court 5' }, meta: { es: 'Bloque sur', en: 'South block' }, floor: 'red', singles: false, walkOrder: 6 },
  { n: 6, id: 'c6', name: { es: 'Cancha 6', en: 'Court 6' }, meta: { es: 'Bloque sur', en: 'South block' }, floor: 'red', singles: false, walkOrder: 7 },
  { n: 7, id: 'c7', name: { es: 'Cancha 7', en: 'Court 7' }, meta: { es: 'Ala oriente', en: 'East wing' }, floor: 'blue', singles: false, walkOrder: 4 },
  { n: 8, id: 'c8', name: { es: 'Cancha 8', en: 'Court 8' }, meta: { es: 'Ala oriente', en: 'East wing' }, floor: 'blue', singles: false, walkOrder: 8 },
  { n: 9, id: 'c9', name: { es: 'Cancha 9', en: 'Court 9' }, meta: { es: 'Más corta', en: 'Shorter' }, floor: 'lime', singles: true, walkOrder: 9 },
];

/** Price of a court in MXN, by kind and minutes: the only place the site keeps it.
    60 is from the owner's screenshot (Friday January 1, 12:00). `null` = the club has not said it yet, and the
    page shows no amount. Not known either: whether evenings or weekends cost more. */
export const COURT_PRICES: Record<'doubles' | 'singles', Record<number, number | null>> = {
  doubles: { 60: 500, 90: null, 120: null },
  singles: { 60: 450, 90: null, 120: null },
};
export const courtPrice = (c: Court, minutes: number) => COURT_PRICES[c.singles ? 'singles' : 'doubles'][minutes] ?? null;

export const courtById = (id: string) => COURTS.find((c) => c.id === id);
export const courtByN = (n: number) => COURTS.find((c) => c.n === n);

export const courtKind = (c: Court, lang: 'es' | 'en') => (c.singles ? '1 v 1' : lang === 'en' ? 'Doubles' : 'Dobles');

/** A padel court. */
const FULL = { w: 10, h: 20 } as const;

export const MAP_2D = {
  /* Metres, x to the right, y down the plan. Measured from the drone photo (public/photo/aerial-top.webp):
     courts 1 to 8 are all the same 10 x 20 m. Only court 9, the 1v1, is smaller. */
  courts: [
    { n: 1, x: -17, y: 1.5, ...FULL, r: 0 },
    { n: 2, x: -18, y: -23.5, ...FULL, r: 0 },
    { n: 3, x: -56, y: 0.7, ...FULL, r: 0 },
    { n: 4, x: -51.1, y: 28, ...FULL, r: 0 },
    { n: 5, x: -36, y: 28, ...FULL, r: 0 },
    { n: 6, x: -20.3, y: 28, ...FULL, r: 0 },
    { n: 7, x: 17.2, y: 10.4, ...FULL, r: 0 },
    { n: 8, x: 37, y: 8, ...FULL, r: 0 }, // really ~19 m further right; brought closer so all nine fit the selector
    { n: 9, x: -31.4, y: -29.8, w: 6.4, h: 17, r: 0 },
  ],
  restaurant: { x: -37, y: -4.6, w: 11, h: 25, r: 0 },
  restroom: { x: -4.5, y: 15.5, w: 5.5, h: 8, r: 0 },
  entrance: { x: -2, y: -16 },
} as const;
