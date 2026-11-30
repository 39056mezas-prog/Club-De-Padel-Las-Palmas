/* Courts — ported from legacy js/data.js. Everything the club edits
   day-to-day about a court lives here. The 3D club is built from MAP_2D below. */

export type Surface = 'glass' | 'clay' | 'solo';

export interface Court {
  n: number;
  id: string;          // matches club_courts.id in mock / Supabase seed
  name: { es: string; en: string };
  meta: { es: string; en: string };
  surface: Surface;
  singles: boolean;
  /** Walking order from the hallway: lower = nearer. Used to pick "la más próxima". */
  walkOrder: number;
  /** Price for one 90-minute slot, MXN. `null` until the club confirms prices. */
  price: number | null;
}

export const COURTS: Court[] = [
  { n: 1, id: 'c1', name: { es: 'Cancha 1', en: 'Court 1' }, meta: { es: 'Chevrolet', en: 'Chevrolet' }, surface: 'glass', singles: false, walkOrder: 1, price: null },
  { n: 2, id: 'c2', name: { es: 'Cancha 2', en: 'Court 2' }, meta: { es: 'Central', en: 'Centre' }, surface: 'glass', singles: false, walkOrder: 2, price: null },
  { n: 3, id: 'c3', name: { es: 'Cancha 3', en: 'Court 3' }, meta: { es: 'Junto al restaurante', en: 'Beside the restaurant' }, surface: 'clay', singles: false, walkOrder: 3, price: null },
  { n: 4, id: 'c4', name: { es: 'Cancha 4', en: 'Court 4' }, meta: { es: 'Bloque sur', en: 'South block' }, surface: 'clay', singles: false, walkOrder: 5, price: null },
  { n: 5, id: 'c5', name: { es: 'Cancha 5', en: 'Court 5' }, meta: { es: 'Bloque sur', en: 'South block' }, surface: 'clay', singles: false, walkOrder: 6, price: null },
  { n: 6, id: 'c6', name: { es: 'Cancha 6', en: 'Court 6' }, meta: { es: 'Bloque sur', en: 'South block' }, surface: 'clay', singles: false, walkOrder: 7, price: null },
  { n: 7, id: 'c7', name: { es: 'Cancha 7', en: 'Court 7' }, meta: { es: 'Ala oriente', en: 'East wing' }, surface: 'glass', singles: false, walkOrder: 4, price: null },
  { n: 8, id: 'c8', name: { es: 'Cancha 8', en: 'Court 8' }, meta: { es: 'Ala oriente', en: 'East wing' }, surface: 'glass', singles: false, walkOrder: 8, price: null },
  { n: 9, id: 'c9', name: { es: 'Cancha 9', en: 'Court 9' }, meta: { es: 'Más corta', en: 'Shorter' }, surface: 'solo', singles: true, walkOrder: 9, price: null },
];

export const courtById = (id: string) => COURTS.find((c) => c.id === id);
export const courtByN = (n: number) => COURTS.find((c) => c.n === n);

export const SURFACE_LABEL: Record<Surface, { es: string; en: string }> = {
  glass: { es: 'Cristal', en: 'Glass' },
  clay: { es: 'Arcilla', en: 'Clay' },
  solo: { es: '1 v 1', en: '1 v 1' },
};

/** Court positions traced from the club's satellite plan, 0–1 across the site.
    The 3D club (three/club) is built from these, so the world and the booking always agree. */
export const MAP_2D = {
  courts: [
    { n: 9, x: .343, y: .186, w: .075, h: .175, r: -8 },
    { n: 2, x: .452, y: .286, w: .090, h: .196, r: -6 },
    { n: 1, x: .492, y: .536, w: .098, h: .228, r: -6 },
    { n: 3, x: .246, y: .530, w: .088, h: .215, r: -4 },
    { n: 4, x: .308, y: .776, w: .067, h: .196, r: -3 },
    { n: 5, x: .388, y: .776, w: .067, h: .196, r: -3 },
    { n: 6, x: .468, y: .776, w: .067, h: .196, r: -3 },
    { n: 7, x: .646, y: .530, w: .110, h: .245, r: -6 },
    { n: 8, x: .822, y: .494, w: .110, h: .245, r: -6 },
  ],
  restaurant: { x: .368, y: .516, w: .098, h: .226, r: -5 },
  restroom: { x: .552, y: .755, w: .045, h: .075, r: -4 },
  entrance: { x: .560, y: .280 },
} as const;
