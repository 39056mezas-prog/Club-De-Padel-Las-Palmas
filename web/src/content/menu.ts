/* ⚠️ SAMPLE STRUCTURE — replace with La Bolea's real menu, then set isSample:false. */
import { isMock } from '../lib/api';

export const MENU = {
  isSample: true,
  sections: [
    { title: { es: 'Para empezar', en: 'To start' }, items: [
      { name: { es: 'Guacamole de la casa', en: 'House guacamole' }, price: '—' },
      { name: { es: 'Aguachile de camarón', en: 'Shrimp aguachile' }, price: '—' },
      { name: { es: 'Tostadas de atún', en: 'Tuna tostadas' }, price: '—' },
    ] },
    { title: { es: 'Fuerte', en: 'Mains' }, items: [
      { name: { es: 'Tacos de pescado', en: 'Fish tacos' }, price: '—' },
      { name: { es: 'Hamburguesa La Bolea', en: 'La Bolea burger' }, price: '—' },
      { name: { es: 'Pasta del día', en: 'Pasta of the day' }, price: '—' },
    ] },
    { title: { es: 'Barra', en: 'Bar' }, items: [
      { name: { es: 'Cerveza de barril', en: 'Draft beer' }, price: '—' },
      { name: { es: 'Michelada Las Palmas', en: 'Las Palmas michelada' }, price: '—' },
      { name: { es: 'Vino de Valle', en: 'Valle de Guadalupe wine' }, price: '—' },
    ] },
  ],
  gallery: ['/photo/tacos.webp', '/photo/michelada.webp', '/photo/sharing.webp', '/photo/dish-plate.webp', '/photo/toast.webp', '/photo/drinks-two.webp'],
} as const;

/** What visitors may see: a made-up menu never shows on the connected site. */
export const menuSections = () => (MENU.isSample && !isMock() ? [] : MENU.sections);
