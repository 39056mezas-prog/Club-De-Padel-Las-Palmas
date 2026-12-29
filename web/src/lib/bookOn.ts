import { CLUB } from '../content/club';
/** VITE_BOOK_ON=playtomic: every way into /reservar opens the club's Playtomic page, and no free times
    or opening hours of ours are shown. It stays on until the club can confirm holds (WhatsApp).
    Remove the variable to bring our own booking page back. */
export const ON_PLAYTOMIC = (import.meta.env as Record<string, string | undefined>).VITE_BOOK_ON === 'playtomic';
export const toPlaytomic = (to: unknown) => (ON_PLAYTOMIC && typeof to === 'string' && to.startsWith('/reservar') ? CLUB.playtomic : null);
