/* The club's clock. Days ("2026-12-29") and hours ("19:00") on the site are always the club's own
   (CLUB.timezone), whatever time zone the visitor's device is in. Never use getHours(), getDate(),
   setHours() or a zoneless new Date('…T00:00') for a booking or an event. */
import { CLUB } from '../content/club';

const DAY = 86400000;
const parts = new Intl.DateTimeFormat('en-US', { timeZone: CLUB.timezone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const read = (d: Date) => Object.fromEntries(parts.formatToParts(d).map((p) => [p.type, p.value]));

/** The club's calendar day at that moment. */
export const clubDay = (d: Date | string = new Date()) => { const p = read(new Date(d)); return `${p.year}-${p.month}-${p.day}`; };
/** The club's wall clock at that moment, "19:00". */
export const clubTime = (d: Date | string) => { const p = read(new Date(d)); return `${p.hour}:${p.minute}`; };
/** The moment when the club's clock shows that day and hour. */
export function clubInstant(day: string, hhmm = '00:00'): Date {
  const wall = Date.parse(`${day}T${hhmm}:00Z`);
  const offset = (t: number) => { const p = read(new Date(t)); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - t; };
  const guess = wall - offset(wall);
  return new Date(wall - offset(guess)); // the second pass settles the days the clock changes
}
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** Today and the days after it. */
export const clubDays = (n: number) => { const today = clubDay(); return Array.from({ length: n }, (_, i) => addDays(today, i)); };
/** 0 = Sunday, like Date.getDay(). */
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
/** A moment as text, on the club's clock. */
export const clubFormat = (iso: string, locale: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString(locale, { ...o, timeZone: CLUB.timezone });
