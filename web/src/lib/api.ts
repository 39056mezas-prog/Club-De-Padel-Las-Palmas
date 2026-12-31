/* DATA ADAPTER — same contract as legacy js/api.js.
   mode 'mock' : in-memory rows shaped like the Supabase tables.
   mode 'booking' : set VITE_BOOKING_URL (the las-palmas-booking edge function). Courts, hours and
                    holds are real; the league table is the club's last published one; events stay
                    empty until the club sends them. No key is needed. See supabase/las-palmas.
   mode 'supabase' : set VITE_SUPABASE_URL + VITE_SUPABASE_PUBLISHABLE_KEY (a project of its own).
   Writes never touch tables directly: holds go through the booking-hold edge function. */
import * as M from './mock';
import { CLUB } from '../content/club';
import { COURTS } from '../content/courts';
import { sampleEvents, type ClubEvent } from '../content/events';
import { PRODUCTS, type Product } from '../content/products';
import { addDays, clubDay, clubInstant, clubTime } from './clubTime';
import { nextFreeSlot as computeNext, slotsForDay, type NextFree, type Slot } from './slots';
import { SlotTakenError, type BookingRow, type ClubCourtRow, type ClubHoursRow, type HoldRequest, type Match, type Round, type Standing, type TakenRange, type Team, type Tournament } from './types';

const env = import.meta.env as Record<string, string | undefined>;
export const cfg = {
  mode: (env.VITE_BOOKING_URL ? 'booking' : env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY ? 'supabase' : 'mock') as 'mock' | 'booking' | 'supabase',
  bookingUrl: env.VITE_BOOKING_URL ?? '',
  url: env.VITE_SUPABASE_URL ?? '',
  key: env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '',
  clubId: CLUB.id,
};
export const isMock = () => cfg.mode === 'mock';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const headers = () => ({ apikey: cfg.key, Authorization: `Bearer ${cfg.key}`, Accept: 'application/json' });

async function bk<T>(op: string, params: Record<string, string> = {}): Promise<T> {
  const r = await fetch(`${cfg.bookingUrl}?${new URLSearchParams({ op, ...params })}`);
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const r = await fetch(`${cfg.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { ...headers(), 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
}

async function sb<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const u = new URL(`${cfg.url}/rest/v1/${path}`);
  Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u, { headers: headers() });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
}

export async function courts(): Promise<ClubCourtRow[]> {
  if (cfg.mode === 'supabase') return sb('club_courts', { select: '*', active: 'eq.true', order: 'number.asc' });
  await sleep(40);
  return M.club_courts.filter((c) => c.active);
}

export async function hours(): Promise<ClubHoursRow[]> {
  if (cfg.mode === 'booking') return bk('hours');
  if (cfg.mode === 'supabase') return sb('club_hours', { select: '*' });
  await sleep(10);
  return M.club_hours;
}

/** Taken ranges for one local day — never who booked them (court_availability privacy rule). */
export async function availability(day: string): Promise<TakenRange[]> {
  const from = clubInstant(day), to = clubInstant(addDays(day, 1));
  if (!isMock()) {
    type Row = { court_number: number; starts_at: string; ends_at: string; status: string };
    const rows = cfg.mode === 'booking'
      ? await bk<Row[]>('availability', { from: from.toISOString(), to: to.toISOString() })
      : await rpc<Row[]>('court_availability', { p_from: from.toISOString(), p_to: to.toISOString() });
    return rows.map((r) => ({ club_court_id: `c${r.court_number}`, during: [r.starts_at, r.ends_at], status: r.status === 'closed' ? 'confirmed' : (r.status as TakenRange['status']) }));
  }
  await sleep(60);
  return M.bookings
    .filter((b) => ['held', 'confirmed', 'played'].includes(b.status))
    .filter((b) => new Date(b.during_start) < to && from < new Date(b.during_end))
    .map((b) => ({ club_court_id: b.club_court_id, during: [b.during_start, b.during_end], status: b.status }));
}

const PENDING = 'lp-pay';
const takePending = () => { try { const id = sessionStorage.getItem(PENDING); sessionStorage.removeItem(PENDING); return id; } catch { return null; } };

/** Back on /reservar without paying: give the court back before showing what is free. */
async function dropPending() {
  const booking = takePending();
  if (booking) await fetch(cfg.bookingUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'release', booking }) }).catch(() => {});
}

/** Back from Stripe. null = not paid; 'refunded' = paid, but the court was gone and the money goes back. */
export async function paid(session: string): Promise<BookingRow | 'refunded' | 'cancelled' | null> {
  type Row = { result: string; id: string; code: string; court: number; start: string; end: string; name: string; phone: string; mxn: number; created_at: string };
  const r = await bk<Row>('paid', { session });
  if (r.result === 'refund') return 'refunded';
  if (r.result === 'cancelled') return 'cancelled'; // the club cancelled it after the payment
  if (r.result !== 'confirmed' && r.result !== 'already') return null;
  takePending();
  return { id: r.id, code: r.code, club_court_id: `c${r.court}`, during_start: new Date(r.start).toISOString(), during_end: new Date(r.end).toISOString(), status: 'confirmed', source: 'web', contact_name: r.name, contact_phone: r.phone, created_at: r.created_at, paid_mxn: r.mxn };
}

const code = () => Array.from(crypto.getRandomValues(new Uint8Array(3))).map((b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

/** Book a slot: confirmed at once, or held for 15 min if the club turns auto_confirm off. Throws SlotTakenError on a clash (HTTP 409 from the edge function). */
export async function hold(req: HoldRequest): Promise<BookingRow> {
  const idempotencyKey = req.idempotencyKey ?? crypto.randomUUID();
  if (!isMock()) {
    const own = cfg.mode === 'booking';
    const r = await fetch(own ? cfg.bookingUrl : `${cfg.url}/functions/v1/booking-hold`, {
      method: 'POST',
      headers: { ...(own ? {} : headers()), 'Content-Type': 'application/json' },
      body: JSON.stringify({ court_number: Number(req.courtId.replace(/\D/g, '')), start: req.startISO, minutes: (Date.parse(req.endISO) - Date.parse(req.startISO)) / 60000, name: req.name, phone: req.phone, idempotency_key: idempotencyKey, website: '' }),
    });
    if (r.status === 409) throw new SlotTakenError();
    if (r.status === 429) throw new Error('Demasiadas solicitudes. Intenta en unos minutos.');
    if (r.status === 502 || r.status === 503) throw new Error(document.documentElement.lang === 'en' ? 'The card payment did not open. Nothing was charged. Please try again.' : 'No se pudo abrir el pago con tarjeta. No se cobró nada. Intenta otra vez.');
    if (!r.ok) throw new Error(await r.text());
    const row = await r.json() as BookingRow & { checkout_url?: string };
    if (!row.checkout_url) return row;
    // the card page is Stripe's. The booking is confirmed there, and /reservar/confirmada shows it.
    try { sessionStorage.setItem(PENDING, row.id); } catch { /* private mode: the hold lapses by itself */ }
    addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }); // "back" would show a frozen page
    location.assign(row.checkout_url);
    return new Promise(() => {});
  }
  await sleep(320);
  const clash = M.bookings.some((b) => b.club_court_id === req.courtId && ['held', 'confirmed', 'played'].includes(b.status)
    && b.during_start < req.endISO && req.startISO < b.during_end);
  if (clash) throw new SlotTakenError();
  const row: BookingRow = {
    id: crypto.randomUUID(), club_court_id: req.courtId, during_start: req.startISO, during_end: req.endISO,
    status: 'confirmed', source: 'web', contact_name: req.name || null, contact_phone: req.phone || null,
    created_at: new Date().toISOString(), code: `LP-${code()}`,
  };
  M.bookings.push(row);
  return row;
}

/* ── staff page (/recepcion) ── */
export interface StaffBooking { code: string; court_number: number; starts_at: string; ends_at: string; status: string; source: string; contact_name: string | null; contact_phone: string | null; created_at: string }
export class StaffKeyError extends Error { constructor() { super('forbidden'); this.name = 'StaffKeyError'; } }

async function staff<T>(key: string, action: string, args: Record<string, unknown>): Promise<T> {
  const r = await fetch(cfg.bookingUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'staff', key, action, ...args }) });
  if (r.status === 403) throw new StaffKeyError();
  if (r.status === 409) throw new SlotTakenError();
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json() as Promise<T>;
}
/** Bookings of one local day, with names. Mock mode shows the sample rows. */
export async function staffBookings(key: string, day: string): Promise<StaffBooking[]> {
  const from = clubInstant(day), to = clubInstant(addDays(day, 1));
  if (cfg.mode === 'booking') return staff(key, 'list', { from: from.toISOString(), to: to.toISOString() });
  return M.bookings.filter((b) => b.status !== 'cancelled' && new Date(b.during_start) < to && from < new Date(b.during_end))
    .map((b) => ({ code: b.code ?? b.id, court_number: Number(b.club_court_id.replace(/\D/g, '')), starts_at: b.during_start, ends_at: b.during_end, status: b.status, source: b.source, contact_name: b.contact_name, contact_phone: b.contact_phone ?? null, created_at: b.created_at }))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at) || a.court_number - b.court_number);
}
export async function staffCancel(key: string, code: string): Promise<void> {
  if (cfg.mode === 'booking') { await staff(key, 'cancel', { code }); return; }
  const b = M.bookings.find((x) => (x.code ?? x.id) === code); if (b) b.status = 'cancelled';
}
export async function staffBlock(key: string, court: number, startISO: string, name: string, minutes: number): Promise<void> {
  if (cfg.mode === 'booking') { await staff(key, 'block', { court_number: court, start: startISO, name, minutes }); return; }
  await hold({ courtId: `c${court}`, startISO, endISO: new Date(Date.parse(startISO) + minutes * 60000).toISOString(), name, phone: '' });
}

export type Assigned = NextFree<(typeof COURTS)[number]>;

/** Earliest free slot + nearest free court + the other courts free then (for ‹ ›).
    Supabase mode will call the next_free_slot RPC; mock mode computes it with the same rules. */
export async function nextFreeSlot(fromDay = new Date(), days: number = CLUB.daysAhead): Promise<Assigned | null> {
  if (!isMock()) {
    type Row = { slot_start: string; slot_end: string; court_numbers: number[] };
    const row = (cfg.mode === 'booking'
      ? await bk<Row[]>('next', { from: fromDay.toISOString(), days: String(days) })
      : await rpc<Row[]>('next_free_slot', { p_from: fromDay.toISOString(), p_days: days }))[0];
    if (!row) return null;
    const free = row.court_numbers.map((n) => COURTS.find((c) => c.n === n)!).filter(Boolean);
    const slot = { day: clubDay(row.slot_start), start: clubTime(row.slot_start), startISO: row.slot_start, endISO: row.slot_end };
    return { slot, court: free[0], free };
  }
  const hrs = await hours();
  for (let i = 0; i < days; i++) {
    const day = addDays(clubDay(fromDay), i);
    const [taken] = await Promise.all([availability(day)]);
    const slots = slotsForDay(day, CLUB.slotStarts, CLUB.slotMinutes, hrs);
    const hit = computeNext(COURTS, slots, taken, new Date());
    if (hit) return hit;
  }
  return null;
}

export async function daySlots(day: string): Promise<{ slots: Slot[]; taken: TakenRange[]; hours: ClubHoursRow[] }> {
  if (cfg.mode === 'booking') await dropPending();
  const [hrs, taken] = await Promise.all([hours(), availability(day)]);
  return { slots: slotsForDay(day, CLUB.slotStarts, CLUB.slotMinutes, hrs), taken, hours: hrs };
}

/* ── tournaments ──
   The mock table is the club's real one on this date; the mock matches and rounds are not real,
   so 'booking' mode leaves them out. */
export const TABLE_DATE = '2026-11-22';
export async function tournaments(): Promise<Tournament[]> {
  if (cfg.mode === 'supabase') return sb('tournaments', { select: '*', visibility: 'eq.public', order: 'starts_at.desc' });
  await sleep(30);
  return M.tournaments;
}
export async function tournament(slug: string): Promise<Tournament> {
  const all = await tournaments();
  return all.find((t) => t.slug === slug) ?? all[0];
}
export async function standings(tournamentId: string): Promise<Standing[]> {
  if (cfg.mode === 'supabase') {
    const snap = await sb<{ rows: Standing[] }[]>('standings_snapshots', { select: 'rows,computed_at,config_version', tournament_id: `eq.${tournamentId}`, order: 'computed_at.desc', limit: '1' });
    return snap[0]?.rows ?? [];
  }
  await sleep(80);
  return M.standings[tournamentId] ?? [];
}
export async function matches(tournamentId: string): Promise<Match[]> {
  if (cfg.mode === 'supabase') return sb('matches', { select: '*,rounds(number,status),match_results(score,status,outcome)', tournament_id: `eq.${tournamentId}` });
  if (cfg.mode === 'booking') return [];
  await sleep(60);
  return M.matches.filter((m) => m.tournament_id === tournamentId);
}
export async function rounds(tournamentId: string): Promise<Round[]> {
  if (cfg.mode === 'supabase') return sb('rounds', { select: '*', tournament_id: `eq.${tournamentId}`, order: 'number.asc' });
  if (cfg.mode === 'booking') return [];
  await sleep(30);
  return M.rounds.filter((r) => r.tournament_id === tournamentId);
}
export async function competitors(tournamentId: string): Promise<Team[]> {
  if (cfg.mode === 'supabase') return sb('teams', { select: 'id,name,seed,group_label,status', tournament_id: `eq.${tournamentId}` });
  await sleep(30);
  return M.teams.filter((t) => t.tournament_id === tournamentId);
}

/* ── events & shop catalog (public read; staff edit in Supabase) ── */
export async function events(): Promise<ClubEvent[]> {
  if (cfg.mode === 'supabase') return sb('events', { select: '*', order: 'starts_at.asc', starts_at: `gte.${new Date(Date.now() - 86400000).toISOString()}` });
  if (cfg.mode === 'booking') return [];
  await sleep(40);
  return sampleEvents();
}
export async function products(): Promise<Product[]> {
  if (cfg.mode === 'supabase') {
    const rows = await sb<{ id: string; name: string; category: Product['category']; kind_es: string; kind_en: string; price_cents: number | null; sizes: string[]; colors: { es: string; en: string }[]; photo: string; in_store: boolean; sort: number }[]>('products', { select: '*', order: 'sort.asc' });
    return rows.map((r) => ({ id: r.id, name: r.name, category: r.category, kind: { es: r.kind_es, en: r.kind_en }, price: r.price_cents == null ? null : r.price_cents / 100, sizes: r.sizes, colors: r.colors, photo: r.photo, in_store: r.in_store, sort: r.sort }));
  }
  await sleep(40);
  return PRODUCTS;
}
