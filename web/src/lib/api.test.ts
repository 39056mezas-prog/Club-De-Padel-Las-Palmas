import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from './api';
import { SlotTakenError } from './types';

describe('api.ts in booking mode', () => {
  const urls: string[] = [];
  beforeEach(() => {
    api.cfg.mode = 'booking'; api.cfg.bookingUrl = 'https://x.supabase.co/functions/v1/las-palmas-booking';
    urls.length = 0;
  });
  afterEach(() => { vi.unstubAllGlobals(); api.cfg.mode = 'mock'; });

  it('reads and holds go to the one function, without a key', async () => {
    let init: RequestInit | undefined;
    vi.stubGlobal('fetch', vi.fn(async (u: string, i?: RequestInit) => { urls.push(u); init = i ?? init; return i ? new Response('{}', { status: 409 }) : Response.json([{ court_number: 3, starts_at: 'a', ends_at: 'b', status: 'held' }]); }));
    expect(await api.availability('2026-12-02')).toEqual([{ club_court_id: 'c3', during: ['a', 'b'], status: 'held' }]);
    expect(urls[0]).toContain('las-palmas-booking?op=availability&from=');
    await expect(api.hold({ courtId: 'c4', startISO: 's', endISO: 'e', name: 'Ana', phone: '6461234567' })).rejects.toBeInstanceOf(SlotTakenError);
    expect(urls[1]).toBe(api.cfg.bookingUrl);
    expect(Object.keys(init!.headers as object)).toEqual(['Content-Type']);
  });

  it('shows no made-up events or matches', async () => {
    const t = await api.tournament('palmasleague');
    expect(await api.events()).toEqual([]);
    expect(await api.matches(t.id)).toEqual([]);
    expect((await api.standings(t.id)).length).toBe(8);
  });
});

describe('api.ts in Supabase mode', () => {
  const calls: { url: string; body: unknown }[] = [];
  let reply: (url: string) => Response;
  beforeEach(() => {
    api.cfg.mode = 'supabase'; api.cfg.url = 'https://x.supabase.co'; api.cfg.key = 'pk';
    calls.length = 0;
    vi.stubGlobal('fetch', vi.fn(async (u: string | URL, init?: RequestInit) => {
      calls.push({ url: String(u), body: init?.body ? JSON.parse(String(init.body)) : null });
      return reply(String(u));
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); api.cfg.mode = 'mock'; });

  it('availability maps the RPC to taken ranges keyed like the content courts', async () => {
    reply = () => Response.json([{ court_number: 3, starts_at: 'a', ends_at: 'b', status: 'held' }, { court_number: 5, starts_at: 'c', ends_at: 'd', status: 'closed' }]);
    const r = await api.availability('2026-12-02');
    expect(calls[0].url).toContain('/rpc/court_availability');
    expect(r).toEqual([{ club_court_id: 'c3', during: ['a', 'b'], status: 'held' }, { club_court_id: 'c5', during: ['c', 'd'], status: 'confirmed' }]);
  });

  it('nextFreeSlot maps court numbers to courts, nearest first', async () => {
    reply = () => Response.json([{ slot_start: '2026-12-02T18:00:00Z', slot_end: '2026-12-02T19:30:00Z', court_numbers: [3, 7, 9] }]);
    const a = await api.nextFreeSlot(new Date('2026-12-02T00:00:00Z'), 7);
    expect(a?.court.n).toBe(3);
    expect(a?.free.map((c) => c.n)).toEqual([3, 7, 9]);
    expect(a?.slot.startISO).toBe('2026-12-02T18:00:00Z');
  });

  it('hold posts the court number to booking-hold and maps 409 to SlotTakenError', async () => {
    reply = () => new Response('{"error":"taken"}', { status: 409 });
    await expect(api.hold({ courtId: 'c4', startISO: 's', endISO: 'e', name: 'Ana', phone: '6461234567' })).rejects.toBeInstanceOf(SlotTakenError);
    expect(calls[0].url).toBe('https://x.supabase.co/functions/v1/booking-hold');
    expect(calls[0].body).toMatchObject({ court_number: 4, name: 'Ana', website: '' });
  });

  it('products map cents and bilingual kind', async () => {
    reply = () => Response.json([{ id: 'p', name: 'Gorras P', category: 'gorras', kind_es: 'Gorra', kind_en: 'Cap', price_cents: 65000, sizes: [], colors: [], photo: '/x', in_store: true, sort: 1 }]);
    const [p] = await api.products();
    expect(p.price).toBe(650);
    expect(p.kind).toEqual({ es: 'Gorra', en: 'Cap' });
  });
});
