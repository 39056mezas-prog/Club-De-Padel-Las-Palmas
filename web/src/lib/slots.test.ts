import { CLUB } from '../content/club';
import { clubInstant } from './clubTime';
import { describe, expect, it } from 'vitest';
import { freeCourtsAt, isTaken, nextFreeSlot, slotsForDay } from './slots';
import type { ClubHoursRow, TakenRange } from './types';

const hours: ClubHoursRow[] = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ club_id: 'x', weekday, opens: '08:00', closes: '22:00' }));
const starts = ['07:00', '08:30', '10:00', '19:00', '20:30'];
const courts = [
  { id: 'a', walkOrder: 2 },
  { id: 'b', walkOrder: 1 },
  { id: 's', walkOrder: 0, singles: true },
];

describe('slots', () => {
  it('drops slots outside opening hours', () => {
    const s = slotsForDay('2026-12-02', starts, 90, hours).map((x) => x.start);
    expect(s).toEqual(['08:30', '10:00', '19:00', '20:30']);
  });

  it('detects overlap', () => {
    const [slot] = slotsForDay('2026-12-02', ['10:00'], 90, hours);
    const taken: TakenRange[] = [{ club_court_id: 'a', during: [slot.startISO, slot.endISO], status: 'confirmed' }];
    expect(isTaken('a', slot, taken)).toBe(true);
    expect(isTaken('b', slot, taken)).toBe(false);
  });

  it('orders free courts by walking distance and prefers doubles', () => {
    const slots = slotsForDay('2026-12-02', ['10:00'], 90, hours);
    const free = freeCourtsAt(courts, slots[0], []);
    expect(free.map((c) => c.id)).toEqual(['b', 'a', 's']);
    const next = nextFreeSlot(courts, slots, [], clubInstant('2026-12-01', '00:00'));
    expect(next?.court.id).toBe('b');
  });

  it('skips past and fully booked slots', () => {
    const slots = slotsForDay('2026-12-02', ['08:30', '10:00'], 90, hours);
    const taken: TakenRange[] = courts.map((c) => ({ club_court_id: c.id, during: [slots[0].startISO, slots[0].endISO], status: 'held' }));
    expect(nextFreeSlot(courts, slots, taken, clubInstant('2026-12-01', '00:00'))?.slot.start).toBe('10:00');
    expect(nextFreeSlot(courts, slots, [], clubInstant('2026-12-02', '09:50'))).toBeNull();
  });

  it('sells the club schedule: every half hour from 6:00, done by 22:30', () => {
    const wed = [{ club_id: 'x', weekday: 3, opens: '06:00:00', closes: '24:00:00' }];
    const at = (m: number) => slotsForDay('2027-01-06', CLUB.slotStarts, m, wed).map((s) => s.start);
    expect(at(60)).toHaveLength(32);
    expect([at(60)[0], at(60)[1], at(60).at(-1)]).toEqual(['06:00', '06:30', '21:30']);
    expect(at(90).at(-1)).toBe('21:00');
    expect(at(120).at(-1)).toBe('20:30');
  });
});
