/* Slot generation and "next free court" logic. Pure functions, so the same
   rules run in mock mode, in tests, and as the reference for the
   next_free_slot RPC. Times are the club's local wall-clock time. */
import { CLUB } from '../content/club';
import { clubInstant, weekday } from './clubTime';
import type { ClubHoursRow, TakenRange } from './types';

export interface Slot { day: string; start: string; startISO: string; endISO: string }
export interface CourtLike { id: string; walkOrder: number; singles?: boolean }

export const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

export function slotsForDay(day: string, starts: readonly string[], slotMinutes: number, hours: ClubHoursRow[]): Slot[] {
  const h = hours.find((r) => r.weekday === weekday(day));
  if (!h) return [];
  const open = toMin(h.opens), close = Math.min(toMin(h.closes), toMin(CLUB.playUntil));
  return starts
    .filter((s) => toMin(s) >= open && toMin(s) + slotMinutes <= close)
    .map((s) => {
      const st = clubInstant(day, s);
      const en = new Date(st.getTime() + slotMinutes * 60000);
      return { day, start: s, startISO: st.toISOString(), endISO: en.toISOString() };
    });
}

export const slotLength = (s: Slot) => (Date.parse(s.endISO) - Date.parse(s.startISO)) / 60000;

export function isTaken(courtId: string, slot: Slot, taken: TakenRange[]): boolean {
  const s = Date.parse(slot.startISO), e = Date.parse(slot.endISO);
  return taken.some((t) => t.club_court_id === courtId && ['held', 'confirmed', 'played'].includes(t.status)
    && Date.parse(t.during[0]) < e && s < Date.parse(t.during[1]));
}

/** Courts free for a slot: doubles before the singles court, then nearest first (walking order from the hallway). */
export function freeCourtsAt<C extends CourtLike>(courts: C[], slot: Slot, taken: TakenRange[]): C[] {
  return courts
    .filter((c) => !isTaken(c.id, slot, taken))
    .sort((a, b) => Number(!!a.singles) - Number(!!b.singles) || a.walkOrder - b.walkOrder);
}

export interface NextFree<C> { slot: Slot; court: C; free: C[] }

/** Earliest slot (after `now`, with a lead time) that has a free court; doubles before singles. */
export function nextFreeSlot<C extends CourtLike>(
  courts: C[], slots: Slot[], taken: TakenRange[], now = new Date(), leadMinutes = 20,
): NextFree<C> | null {
  const cutoff = now.getTime() + leadMinutes * 60000;
  for (const slot of slots) {
    if (Date.parse(slot.startISO) < cutoff) continue;
    const free = freeCourtsAt(courts, slot, taken);
    if (free.length) {
      return { slot, court: free[0], free };
    }
  }
  return null;
}
