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

const PHOTOS: Record<number, CourtPhoto> = {
  1: air([[565, 625], [870, 815], [750, 974], [417, 743]]),
  2: air([[243, 416], [487, 580], [371, 669], [102, 508]]),
  3: { ...air([[38, 1018], [333, 1278], [143, 1438], [-152, 1178]]), mark: [150, 1232] },
  4: air([[537, 1313], [935, 1648], [776, 1840], [398, 1470]]),
  5: air([[747, 1108], [1144, 1403], [1003, 1567], [610, 1239]]),
  6: air([[942, 931], [1324, 1190], [1204, 1327], [830, 1026]]),
  7: air([[1023, 441], [1336, 609], [1207, 710], [894, 542]]),
  8: { ...air([[1318, 198], [1620, 381], [1525, 425], [1239, 266]]), mark: [1312, 262] },
  9: { src: '/photo/court9-air.webp', w: 1440, h: 1920, box: [150, 1296, 1013, 1920], line: [[816, 1297], [1013, 1419], [530, 1997], [148, 1997]], mark: [668, 1610] },
};

export const courtPhoto = (n?: number | null): CourtPhoto => PHOTOS[n ?? 1] ?? PHOTOS[1];

/** object-position that keeps the court in a plain cover crop */
export function photoPos(n?: number | null) {
  const { w, h, box } = courtPhoto(n);
  const at = (a: number, b: number, size: number) => `${Math.round(Math.min(1, Math.max(0, ((a + b) / 2 / size - 0.5) * 1.6 + 0.5)) * 100)}%`;
  return `${at(box[0], box[2], w)} ${at(box[1], box[3], h)}`;
}
