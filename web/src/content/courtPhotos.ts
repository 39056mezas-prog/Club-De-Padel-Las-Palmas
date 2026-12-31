/* What each court looks like: always from the air, with the court's edges drawn. The owner prefers this view
   (December 31, 2026) because it shows the floor of the court and where it is, so don't go back to photos from the ground.
   Courts were matched to the photo on December 30, 2026. The photo ends before courts 3 and 8 do. */

type Point = readonly [number, number];
export interface CourtPhoto {
  src: string;
  /** size of the file in pixels; everything below is measured in them */
  w: number; h: number;
  /** the court in the photo: left, top, right, bottom. The page keeps this part in the free space. */
  box: readonly [number, number, number, number];
  /** the four corners of the court */
  line: readonly Point[];
  /** where its number goes, if not in the middle */
  mark?: Point;
}

const air = (line: readonly Point[]): CourtPhoto => {
  const x = line.map((p) => p[0]), y = line.map((p) => p[1]);
  return { src: '/photo/club-air.webp', w: 1440, h: 1911, line, box: [Math.max(0, Math.min(...x)), Math.min(...y), Math.min(1440, Math.max(...x)), Math.max(...y)] };
};

/* Each corner is where the fence meets the ground (the white kerb), read off the photo at 3x on December 31, 2026.
   Follow the kerb, not the paint: a line between two different edges looks crooked. The roof hides the end of court 7. */
const PHOTOS: Record<number, CourtPhoto> = {
  1: air([[565, 626], [899, 848], [749, 986], [415, 745]]),
  2: air([[247, 415], [517, 602], [380, 718], [97, 518]]),
  3: { ...air([[37, 1018], [376, 1303], [179, 1486], [-159, 1178]]), mark: [160, 1240] },
  4: air([[538, 1312], [962, 1662], [773, 1887], [345, 1488]]),
  5: air([[750, 1107], [1167, 1418], [1001, 1616], [580, 1267]]),
  6: air([[937, 927], [1350, 1202], [1203, 1376], [784, 1070]]),
  7: air([[1027, 440], [1337, 618], [1214, 735], [899, 545]]),
  8: { ...air([[1322, 198], [1652, 353], [1552, 456], [1212, 286]]), mark: [1325, 270] },
  9: { src: '/photo/court9-air.webp', w: 1440, h: 1920, box: [170, 1295, 1053, 1920], line: [[817, 1295], [1053, 1462], [557, 2033], [92, 2033]], mark: [690, 1620] },
};

export const courtPhoto = (n?: number | null): CourtPhoto => PHOTOS[n ?? 1] ?? PHOTOS[1];

/** object-position that keeps the court in a plain cover crop */
export function photoPos(n?: number | null) {
  const { w, h, box } = courtPhoto(n);
  const at = (a: number, b: number, size: number) => `${Math.round(Math.min(1, Math.max(0, ((a + b) / 2 / size - 0.5) * 1.6 + 0.5)) * 100)}%`;
  return `${at(box[0], box[2], w)} ${at(box[1], box[3], h)}`;
}
