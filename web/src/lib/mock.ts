/* MOCK DATA — rows shaped exactly like the Supabase tables (port of legacy js/mock.js).
   The league table is the real Palmas Padel League 2026 Group A as of 22 Nov 2026.
   Opening hours are a sensible default, NOT confirmed by the club. */
import { addDays, clubDay, clubInstant, weekday } from './clubTime';
import type { BookingRow, ClubCourtRow, ClubHoursRow, Match, Round, Standing, Team, Tournament } from './types';

const CLUB = 'las-palmas';
const iso = (d: Date) => d.toISOString();

export const club_courts: ClubCourtRow[] = [
  { id: 'c1', club_id: CLUB, number: 1, name: 'Chevrolet', surface: 'glass', singles: false, active: true },
  { id: 'c2', club_id: CLUB, number: 2, name: null, surface: 'glass', singles: false, active: true },
  { id: 'c3', club_id: CLUB, number: 3, name: null, surface: 'clay', singles: false, active: true },
  { id: 'c4', club_id: CLUB, number: 4, name: null, surface: 'clay', singles: false, active: true },
  { id: 'c5', club_id: CLUB, number: 5, name: null, surface: 'clay', singles: false, active: true },
  { id: 'c6', club_id: CLUB, number: 6, name: null, surface: 'clay', singles: false, active: true },
  { id: 'c7', club_id: CLUB, number: 7, name: null, surface: 'glass', singles: false, active: true },
  { id: 'c8', club_id: CLUB, number: 8, name: null, surface: 'glass', singles: false, active: true },
  { id: 'c9', club_id: CLUB, number: 9, name: '1v1', surface: 'glass', singles: true, active: true },
];

export const club_hours: ClubHoursRow[] = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
  club_id: CLUB, weekday,
  opens: weekday === 0 || weekday === 6 ? '08:00' : '06:00',
  closes: weekday === 0 || weekday === 6 ? '22:00' : '23:00',
}));

/** A believable week of bookings (deterministic), so the grid is never empty. */
export const bookings: BookingRow[] = (() => {
  const out: BookingRow[] = [];
  const today = clubDay();
  let s = 7;
  const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let d = 0; d < 7; d++) {
    const day = addDays(today, d);
    for (const c of club_courts) {
      for (let hh = 7; hh <= 21; hh += 1.5) {
        const weekend = weekday(day) === 0 || weekday(day) === 6;
        const peak = hh >= 17 || (weekend && hh >= 9);
        if (rnd() < (peak ? 0.42 : 0.12)) {
          const st = clubInstant(day, `${String(Math.floor(hh)).padStart(2, '0')}:${hh % 1 ? '30' : '00'}`);
          const en = new Date(st.getTime() + 90 * 60000);
          out.push({ id: `b${out.length}`, club_court_id: c.id, during_start: iso(st), during_end: iso(en), status: 'confirmed', source: rnd() < 0.4 ? 'walk_in' : 'web', contact_name: null, created_at: iso(clubInstant(today)) });
        }
      }
    }
  }
  return out;
})();

const T_ID = 'palmasleague';
export const tournaments: Tournament[] = [{
  id: T_ID, slug: 'palmasleague', name: 'Palmas Padel League 2026',
  description: 'Liga por equipos · 8 organizaciones · 28 encuentros',
  status: 'in_progress', starts_at: '2026-09-06T16:00:00Z', venue: 'Club de Padel Las Palmas, Ensenada',
  matches_played: 108, matches_total: 252,
}];

const TEAMS: [string, string, string][] = [
  ['t1', 'Padelisa Padel Club', 'PAD'], ['t2', 'MUVA', 'MUV'], ['t3', 'M7', 'M7'], ['t4', 'Fundación Zoe', 'ZOE'],
  ['t5', 'Universe Power', 'UNI'], ['t6', 'RH (Rancho Huesca)', 'RH'], ['t7', 'Travis Kicks', 'TRV'], ['t8', 'Hotel Las Palmas', 'HLP'],
];
export const teams: Team[] = TEAMS.map(([id, name, abbr], i) => ({ id, tournament_id: T_ID, name, abbr, seed: i + 1, group_label: 'A', status: 'active' }));

const RAW: [string, string, number, number, number, number, number, number, number][] = [
  ['t1', 'Padelisa Padel Club', 23, 20, 7, 43, 19, 304, 226],
  ['t2', 'MUVA', 23, 20, 7, 43, 23, 331, 257],
  ['t3', 'M7', 16, 14, 13, 31, 28, 269, 265],
  ['t4', 'Fundación Zoe', 15, 14, 13, 33, 29, 280, 260],
  ['t5', 'Universe Power', 13, 12, 15, 33, 32, 286, 296],
  ['t6', 'RH (Rancho Huesca)', 12, 11, 16, 25, 37, 261, 280],
  ['t7', 'Travis Kicks', 12, 11, 16, 24, 38, 242, 301],
  ['t8', 'Hotel Las Palmas', 6, 6, 21, 19, 45, 244, 332],
];
export const standings: Record<string, Standing[]> = {
  [T_ID]: RAW.map(([id, name, pts, w, l, sw, sl, pf, pa], i) => ({
    position: i + 1, competitor: id, competitorName: name, played: w + l, wins: w, draws: 0, losses: l,
    pointsFor: pf, pointsAgainst: pa, pointDiff: pf - pa, setsWon: sw, setsLost: sl, rankingPoints: pts, tied: pts === 23,
  })),
};

export const rounds: Round[] = [];
export const matches: Match[] = [];
(() => {
  const base = new Date('2026-09-06T16:00:00Z');
  let mid = 0;
  for (let r = 1; r <= 7; r++) {
    const when = new Date(base); when.setDate(base.getDate() + (r - 1) * 14);
    const done = r <= 4;
    rounds.push({ id: `r${r}`, tournament_id: T_ID, number: r, status: done ? 'completed' : r === 5 ? 'in_progress' : 'published', starts_at: iso(when), label: `Jornada ${r}` });
    const order = teams.map((t) => t.id);
    for (let p = 0; p < 4; p++) {
      matches.push({
        id: `m${mid++}`, tournament_id: T_ID, round_id: `r${r}`, court_id: club_courts[p % 9].id,
        status: done ? 'completed' : r === 5 ? 'in_progress' : 'scheduled',
        scheduled_at: iso(new Date(when.getTime() + p * 90 * 60000)),
        sideA: order[p], sideB: order[7 - p],
        score: done ? { a: 3 + ((r + p) % 4), b: 1 + ((r * 2 + p) % 4) } : null,
      });
    }
  }
})();
