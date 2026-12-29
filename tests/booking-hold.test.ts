import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, parseRange, validate, type Deps } from '../supabase/functions/las-palmas-booking/handler.ts';

const row = { id: 'b1', code: 'LP-ABC123', club_court_id: 'uuid', during: '["2026-12-02 18:00:00+00","2026-12-02 19:30:00+00")', status: 'held', hold_expires_at: '2026-12-01T18:15:00Z', contact_name: 'Ana', contact_phone: '6461234567', created_at: new Date().toISOString() };
const deps = (over: Partial<Deps> = {}): Deps => ({ rpc: async () => ({ data: row, error: null }), hashIp: async (ip) => `h:${ip}`, allowedOrigins: ['https://laspalmaspadel.com'], ...over });
const post = (body: unknown, headers: Record<string, string> = {}) => new Request('https://x/booking-hold', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://laspalmaspadel.com', ...headers }, body: JSON.stringify(body) });
const good = { court_number: 3, start: '2026-12-02T18:00:00.000Z', name: 'Ana Ruiz', phone: '646 123 4567', idempotency_key: 'k-12345678', website: '' };

test('parseRange reads Postgres tstzrange text', () => {
  assert.deepEqual(parseRange(row.during), ['2026-12-02T18:00:00.000Z', '2026-12-02T19:30:00.000Z']);
});

test('validate rejects bad fields', () => {
  assert.equal(validate({ ...good, phone: '646' }), 'phone');
  assert.equal(validate({ ...good, court_number: 0 }), 'court_number');
  assert.equal(validate({ ...good, name: 'A' }), 'name');
  assert.equal(validate({ ...good, start: 'nope' }), 'start');
  assert.equal(typeof validate(good), 'object');
});

test('a hold returns 201 in the shape the site expects, with hashed IP and a staff notice', async () => {
  let args: Record<string, unknown> = {}; let notified = false;
  const r = await handle(post(good, { 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }), deps({ rpc: async (a) => { args = a; return { data: row, error: null }; }, notify: async () => { notified = true; } }));
  assert.equal(r.status, 201);
  const b = await r.json();
  assert.equal(b.code, 'LP-ABC123');
  assert.equal(b.club_court_id, 'c3');
  assert.equal(b.during_start, '2026-12-02T18:00:00.000Z');
  assert.equal(args.p_ip_hash, 'h:1.2.3.4');
  assert.equal(args.p_court_number, 3);
  assert.ok(notified);
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://laspalmaspadel.com');
});

test('conflicts are 409, rate limits 429, rule breaks 400', async () => {
  const err = (code: string, message = 'x') => deps({ rpc: async () => ({ data: null, error: { code, message } }) });
  assert.equal((await handle(post(good), err('23P01', 'conflicting key value violates exclusion constraint "bookings_no_overlap"'))).status, 409);
  assert.equal((await handle(post(good), err('P0429'))).status, 429);
  assert.equal((await handle(post(good), err('22023', 'not a bookable slot'))).status, 400);
  assert.equal((await handle(post(good), err('XX000'))).status, 500);
});

test('the honeypot answers like a success and stores nothing', async () => {
  let called = false;
  const r = await handle(post({ ...good, website: 'http://spam' }), deps({ rpc: async () => { called = true; return { data: row, error: null }; } }));
  assert.equal(r.status, 202);
  assert.equal(called, false);
});

test('preflight and wrong methods', async () => {
  assert.equal((await handle(new Request('https://x', { method: 'OPTIONS', headers: { origin: 'https://padelpalmas-git-v2-3d-x.vercel.app' } }), deps())).headers.get('access-control-allow-origin'), 'https://padelpalmas-git-v2-3d-x.vercel.app');
  assert.equal((await handle(new Request('https://x', { method: 'GET' }), deps())).status, 405);
  assert.equal((await handle(new Request('https://x', { method: 'POST', body: '{' }), deps())).status, 400);
});

test('a replayed hold does not notify staff twice', async () => {
  let n = 0;
  const old = { ...row, created_at: new Date(Date.now() - 5 * 60_000).toISOString() };
  await handle(post(good), deps({ rpc: async () => ({ data: old, error: null }), notify: async () => { n++; } }));
  assert.equal(n, 0);
});
