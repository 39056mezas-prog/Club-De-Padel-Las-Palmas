import { test } from 'node:test';
import assert from 'node:assert/strict';
import { giveUp, openCheckout, settle, setupWebhook, type PayDeps } from '../supabase/functions/las-palmas-booking/pay.ts';
import { handle } from '../supabase/functions/las-palmas-booking/handler.ts';

const ID = '11111111-2222-4333-8444-555555555555', CS = 'cs_test_abcdefghijkl';
const page = (o = {}) => ({ id: CS, url: 'https://checkout.stripe.com/x', status: 'open', payment_status: 'unpaid', amount_total: 50000, currency: 'mxn', payment_intent: 'pi_1', metadata: { app: 'las-palmas', booking: ID }, ...o });
function setup(session = page(), done: Record<string, unknown> = { result: 'confirmed', code: 'LP-ABC123', court: 3 }) {
  const log: unknown[][] = [];
  const d = {
    stripe: async (m: string, p: string, f?: unknown, k?: string) => { log.push([m, p, f, k]); return session; },
    attach: async (...a: unknown[]) => { log.push(['attach', ...a]); }, sessionOf: async () => CS,
    release: async (b: string) => { log.push(['release', b]); },
    done: async (...a: unknown[]) => { log.push(['done', ...a]); return done; },
    notify: async () => { log.push(['notify']); },
  } as unknown as PayDeps;
  return { d, log, has: (x: string) => log.some((l) => l.slice(0, 2).join(' ').includes(x)) };
}
const b = { id: ID, code: 'LP-ABC123', court: 3, start: '2027-01-07T01:30:00Z', end: '2027-01-07T03:00:00Z', mxn: 580 };

test('the card page asks for the price in cents, in pesos, and outlives nothing', async () => {
  const { d, log } = setup();
  assert.equal(await openCheckout(b, 'https://padelpalmas.vercel.app', d), 'https://checkout.stripe.com/x');
  const f = log[0][2] as Record<string, string>;
  assert.equal(f['line_items[0][price_data][unit_amount]'], '58000');
  assert.equal(f['line_items[0][price_data][currency]'], 'mxn');
  assert.match(f['line_items[0][price_data][product_data][name]'], /Cancha 3 .*6 de enero, 17:30 a 19:00/);
  const left = Number(f.expires_at) - Date.now() / 1000;
  assert.ok(left >= 30 * 60 && left < 35 * 60);
  assert.deepEqual(log[1], ['attach', ID, CS]);
});
test('if Stripe fails, the court is released', async () => {
  const { d, has } = setup();
  d.stripe = async () => { throw new Error('down'); };
  await assert.rejects(openCheckout(b, 'x', d));
  assert.ok(has('release'));
});
test('paid is confirmed and the club is told', async () => {
  const { d, log, has } = setup(page({ status: 'complete', payment_status: 'paid' }));
  assert.equal((await settle(CS, d)).result, 'confirmed');
  assert.deepEqual(log.find((l) => l[0] === 'done'), ['done', ID, CS, 500, 'pi_1']);
  assert.ok(has('notify') && !has('refunds'));
});
test('paid for a court that is gone is refunded once', async () => {
  const { d, log, has } = setup(page({ status: 'complete', payment_status: 'paid' }), { result: 'refund' });
  await settle(CS, d);
  assert.deepEqual(log.at(-1), ['POST', 'refunds', { payment_intent: 'pi_1' }, `refund-${CS}`]);
  assert.ok(!has('notify'));
});
test('unpaid never confirms, and other shops on the account are left alone', async () => {
  const a = setup(); assert.equal((await settle(CS, a.d)).result, 'open'); assert.ok(!a.has('done') && !a.has('release'));
  const o = setup(page({ payment_status: 'paid', metadata: {} })); await settle(CS, o.d); assert.ok(!o.has('done') && !o.has('refunds'));
});
test('giving up closes the page before the court is free, and never drops a paid one', async () => {
  const a = setup(); await giveUp(ID, a.d);
  const i = a.log.findIndex((l) => String(l[1]).endsWith('/expire')), j = a.log.findIndex((l) => l[0] === 'release');
  assert.ok(i >= 0 && j > i);
  const p = setup(page({ payment_status: 'paid' })); await giveUp(ID, p.d); assert.ok(p.has('done') && !p.has('release'));
});
test('the webhook is created once', async () => {
  const d = (data: unknown[]) => ({ stripe: async () => ({ data }) }) as unknown as PayDeps;
  assert.equal(await setupWebhook('u', d([])), 'created');
  assert.equal(await setupWebhook('u', d([{ url: 'u', status: 'enabled' }])), 'exists');
});
test('a hold with a price answers the card page and does not tell the club yet', async () => {
  let told = false;
  const row = { id: ID, code: 'LP-ABC123', club_court_id: 'u', during: '["2027-01-07 01:30:00+00","2027-01-07 03:00:00+00")', status: 'held', hold_expires_at: 'x', contact_name: 'Ana', contact_phone: '6461234567', created_at: new Date().toISOString(), price_mxn: 580 };
  const post = () => new Request('https://x', { method: 'POST', body: JSON.stringify({ court_number: 3, start: b.start, name: 'Ana', phone: '6461234567', idempotency_key: 'k-12345678', minutes: 90 }) });
  const deps = { rpc: async () => ({ data: row, error: null }), hashIp: async () => 'h', notify: async () => { told = true; }, allowedOrigins: ['https://padelpalmas.vercel.app'] };
  const r = await handle(post(), { ...deps, pay: async (_, site) => `${site}/card` });
  assert.equal((await r.json()).checkout_url, 'https://padelpalmas.vercel.app/card');
  assert.equal(told, false);
  assert.equal((await handle(post(), { ...deps, pay: async () => { throw new Error('x'); } })).status, 502);
  assert.equal((await handle(post(), deps)).status, 503);
});
