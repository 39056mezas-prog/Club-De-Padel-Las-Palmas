/* The club's photos (public/photo/<id>.webp and <id>-sq.webp), grouped by what they show. */
export type PhotoTag = 'padel' | 'club' | 'bolea';
export interface Photo { id: string; tag: PhotoTag; es: string; en: string }
const p = (id: string, tag: PhotoTag, es: string, en: string): Photo => ({ id, tag, es, en });

export const PHOTOS: Photo[] = [
  p('court-night', 'padel', 'Cancha 1, de noche', 'Court 1 at night'),
  p('court-serve', 'padel', 'Saque bajo las luces', 'Serving under the lights'),
  p('highfive', 'padel', 'Punto ganado', 'Point won'),
  p('women-night', 'padel', 'Liga nocturna', 'League night'),
  p('kid', 'padel', 'La siguiente generación', 'The next generation'),
  p('clay-dusk', 'club', 'Arcilla, hora morada', 'Clay, purple hour'),
  p('court-dusk', 'club', 'Atardecer en la cancha', 'Dusk on court'),
  p('entrance-dusk', 'club', 'La Bolea al caer la tarde', 'La Bolea at dusk'),
  p('lounge', 'club', 'Lounge junto a la cancha', 'Lounge beside the court'),
  p('brand-court', 'club', 'Las Palmas', 'Las Palmas'),
  p('dish-plate', 'bolea', 'Camarón y chorizo', 'Shrimp and chorizo'),
  p('dish-fork', 'bolea', 'Del mar a la mesa', 'From the sea to the table'),
  p('tacos', 'bolea', 'Tacos en La Bolea', 'Tacos at La Bolea'),
  p('michelada', 'bolea', 'Michelada de la casa', 'House michelada'),
  p('drinks-two', 'bolea', 'Dos para la mesa', 'Two for the table'),
  p('toast', 'bolea', 'Después del partido', 'After the match'),
  p('sharing', 'bolea', 'Para la mesa', 'For the table'),
  p('aerial-top', 'club', 'El club desde el aire', 'The club from the air'),
];
export const FOOD = PHOTOS.filter((x) => x.tag === 'bolea');
