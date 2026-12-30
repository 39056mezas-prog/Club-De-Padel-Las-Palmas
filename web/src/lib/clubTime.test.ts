import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays, clubDay, clubInstant, clubTime, weekday } from './clubTime';
import { slotsForDay } from './slots';

afterEach(() => { vi.unstubAllEnvs(); });

describe.each(['America/Tijuana', 'America/Mexico_City', 'Europe/Madrid', 'Pacific/Auckland'])('a device in %s', (zone) => {
  it('books the club hour', () => {
    vi.stubEnv('TZ', zone);
    expect(new Date('2026-12-29T12:00:00Z').getTimezoneOffset()).toBe({ 'America/Tijuana': 480, 'America/Mexico_City': 360, 'Europe/Madrid': -60, 'Pacific/Auckland': -780 }[zone]);
    const [s] = slotsForDay('2026-12-29', ['19:00'], 90, [{ club_id: 'x', weekday: 2, opens: '06:00', closes: '24:00' }]);
    expect([s.startISO, s.endISO]).toEqual(['2026-12-30T03:00:00.000Z', '2026-12-30T04:30:00.000Z']);
    expect([clubDay(s.startISO), clubTime(s.startISO)]).toEqual(['2026-12-29', '19:00']);
  });
});

it('follows daylight saving', () => {
  expect(clubInstant('2026-07-01', '07:00').toISOString()).toBe('2026-07-01T14:00:00.000Z');
  // clocks go forward on March 14, 2027 and back on November 7, 2027
  expect(clubInstant('2027-03-14', '00:00').toISOString()).toBe('2027-03-14T08:00:00.000Z');
  expect(clubInstant('2027-03-14', '07:00').toISOString()).toBe('2027-03-14T14:00:00.000Z');
  expect(clubInstant('2027-11-07', '07:00').toISOString()).toBe('2027-11-07T15:00:00.000Z');
});

it('counts days', () => { expect(addDays('2026-12-31', 1)).toBe('2027-01-01'); expect(weekday('2026-12-29')).toBe(2); });
