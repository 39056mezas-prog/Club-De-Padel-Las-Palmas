/* Shop catalog: browse online, buy in person. Shaped like the Supabase `products` table.
   TODO(club): prices, sizes and stock. Photos are cropped from the shop walk-through. */
export type ProductCategory = 'playeras' | 'sudaderas' | 'gorras' | 'accesorios';
export interface Product {
  id: string; name: string; category: ProductCategory; price: number | null;
  sizes: string[]; colors: { es: string; en: string }[]; photo: string; in_store: boolean; sort: number;
  kind: { es: string; en: string };
}
const c = (es: string, en: string) => ({ es, en });
export const PRODUCTS: Product[] = [
  { id: 'p1', name: 'Crewneck Padel Club', category: 'sudaderas', kind: c('Sudadera', 'Sweatshirt'), price: null, sizes: ['S', 'M', 'L', 'XL'], colors: [c('crema', 'cream')], photo: '/shop/crewneck-padel-club.webp', in_store: true, sort: 1 },
  { id: 'p2', name: 'Crew Padel Palmas', category: 'sudaderas', kind: c('Sudadera', 'Sweatshirt'), price: null, sizes: ['S', 'M', 'L', 'XL'], colors: [c('negra', 'black')], photo: '/shop/crew-padel-palmas.webp', in_store: true, sort: 2 },
  { id: 'p3', name: 'Playera Palmas Club', category: 'playeras', kind: c('Playera', 'T-shirt'), price: null, sizes: ['S', 'M', 'L', 'XL'], colors: [c('blanca', 'white')], photo: '/shop/playera-palmas-club.webp', in_store: true, sort: 3 },
  { id: 'p4', name: 'Manga larga Padel Palmas Crew', category: 'playeras', kind: c('Manga larga', 'Long sleeve'), price: null, sizes: ['S', 'M', 'L', 'XL'], colors: [c('negra', 'black')], photo: '/shop/manga-larga-crew.webp', in_store: true, sort: 4 },
  { id: 'p5', name: 'Playera Padel Palmas Crew', category: 'playeras', kind: c('Playera', 'T-shirt'), price: null, sizes: ['S', 'M', 'L', 'XL'], colors: [c('negra con dorado', 'black with gold')], photo: '/shop/playera-crew-dorado.webp', in_store: true, sort: 5 },
  { id: 'p6', name: 'Gorras P', category: 'gorras', kind: c('Gorra', 'Cap'), price: null, sizes: [], colors: [c('negro', 'black'), c('crema', 'cream'), c('verde', 'green'), c('arena', 'sand')], photo: '/shop/gorras-p.webp', in_store: true, sort: 6 },
  { id: 'p7', name: 'Paletero Siux Hiro Star', category: 'accesorios', kind: c('Paletero', 'Racket bag'), price: null, sizes: [], colors: [c('negro y azul', 'black and blue')], photo: '/shop/paletero.webp', in_store: true, sort: 7 },
  { id: 'p8', name: 'Mochila de pádel', category: 'accesorios', kind: c('Mochila', 'Backpack'), price: null, sizes: [], colors: [c('negra', 'black')], photo: '/shop/mochila.webp', in_store: true, sort: 8 },
];
