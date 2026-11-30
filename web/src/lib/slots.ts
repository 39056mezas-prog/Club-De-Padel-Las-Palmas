/* Slot generation and "next free court" logic. Pure functions, so the same
   rules run in mock mode, in tests, and as the reference for the
   next_free_slot RPC. Times are the club's local wall-clock time. */
import type { ClubHoursRow, TakenRange } from './types';

export interface Slot { day: string; start: string; startISO: string; endISO: string }
export interface CourtLike { id: string; walkOrder: number; singles?: boolean }

const pad = (n: number) => String(n).padStart(2, '0');
export const dayISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

export function slotsForDay(day: string, starts: readonly string[], slotMinutes: number, hours: ClubHoursRow[]): Slot[] {
  const date = new Date(`${day}T00:00:00`);
  const h = hours.find((r) => r.weekday === date.getDay());
  if (!h) return [];
  const open = toMin(h.opens), close = toMin(h.closes);
  return starts
    .filter((s) => toMin(s) >= open && toMin(s) + slotMinutes <= close)
    .map((s) => {
      const st = new Date(`${day}T${s}:00`);
      const en = new Date(st.getTime() + slotMinutes * 60000);
      return { day, start: s, startISO: st.toISOString(), endISO: en.toISOString() };
    });
}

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
