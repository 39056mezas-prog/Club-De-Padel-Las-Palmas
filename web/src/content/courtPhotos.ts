/* What each court looks like, always from the air: the owner prefers that view (December 31, 2026) because it shows the
   floor of the court and where it is, so don't go back to pictures from the ground.
   `courtPhoto` is the court in the Blender scene of the club, for the booking pages (the owner's ask, January 2, 2027).
   `dronePhoto` is the real drone photo, for /club. */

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

/* The renders, each with its own court in the middle. The corners come from the scene's camera (work/court-stills/courts.py on the owner's PC). */
const render = (n: number, line: readonly Point[]): CourtPhoto => {
  const x = line.map((p) => p[0]), y = line.map((p) => p[1]);
  return { src: `/photo/court-3d-${n}.webp`, w: 2000, h: 1500, line, box: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] };
};
const RENDERS: Record<number, CourtPhoto> = {
  1: render(1, [[818, 1014], [1159, 1024], [1148, 536], [872, 529]]),
  2: render(2, [[818, 1014], [1159, 1024], [1148, 536], [872, 529]]),
  3: render(3, [[819, 986], [1111, 1020], [1154, 549], [908, 525]]),
  4: render(4, [[818, 1014], [1159, 1024], [1148, 536], [872, 529]]),
  5: render(5, [[818, 1014], [1159, 1024], [1148, 536], [872, 529]]),
  6: render(6, [[1009, 1026], [1263, 902], [993, 531], [769, 617]]),
  7: render(7, [[823, 1013], [1154, 1023], [1145, 535], [875, 528]]),
  8: render(8, [[818, 1014], [1159, 1024], [1148, 536], [872, 529]]),
  9: render(9, [[793, 959], [969, 1024], [1175, 573], [1025, 529]]),
};

/* The drone photo. Courts were matched to it on December 30, 2026; it ends before courts 3 and 8 do. Each corner is where the fence meets the ground (the white kerb), read off the photo at 3x on December 31, 2026.
   Follow the kerb, not the paint: a line between two different edges looks crooked. The roof hides the end of court 7. */
const DRONE: Record<number, CourtPhoto> = {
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

export const courtPhoto = (n?: number | null): CourtPhoto => RENDERS[n ?? 1] ?? RENDERS[1];
export const dronePhoto = (n: number): CourtPhoto => DRONE[n] ?? DRONE[1];

/** object-position that keeps the court in a plain cover crop */
export function photoPos(n?: number | null) {
  const { w, h, box } = courtPhoto(n);
  const at = (a: number, b: number, size: number) => `${Math.round(Math.min(1, Math.max(0, ((a + b) / 2 / size - 0.5) * 1.6 + 0.5)) * 100)}%`;
  return `${at(box[0], box[2], w)} ${at(box[1], box[3], h)}`;
}
