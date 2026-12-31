/* las-palmas-booking: the only door between the website and the `las_palmas` schema.
     GET  ?op=hours                     opening hours
     GET  ?op=availability&from=&to=    taken ranges, never who booked
     GET  ?op=next&from=&days=          next free slot and the courts free then
     POST                               book a court (rules in las_palmas.request_hold)
     GET  ?op=paid&session=             the visitor is back from Stripe: is it paid, and which booking
     POST {op:'release', booking}       the visitor left Stripe without paying
     POST ?op=stripe                    Stripe reports a page paid or closed (pay.ts)
     POST {op:'staff', key, action}     the staff page: list, cancel, block (staff.ts)
   It is public on purpose (visitors have no account), so it is deployed without JWT checks: every
   input is validated here and in the database, and holds are limited per phone and per IP.
   SUPABASE_DB_URL comes from the platform. Optional secrets: ALLOWED_ORIGINS, RESEND_API_KEY (an email to the club for each new booking), STRIPE_KEY (card payment). */
import postgres from 'npm:postgres@3.4.5';
import { corsFor, handle, type HoldRow } from './handler.ts';
import { read } from './read.ts';
import { staff } from './staff.ts';
import { noticeEmail, type Notice } from './notice.ts';
import { giveUp, isSession, isUuid, openCheckout, settle, setupWebhook, type Paid, type PayDeps } from './pay.ts';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 3 });
const mailKey = Deno.env.get('RESEND_API_KEY');
const stripeKey = Deno.env.get('STRIPE_KEY');
const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? 'https://padelpalmas.vercel.app').split(',').map((s) => s.trim()).filter(Boolean);

/** Every query runs as las_palmas_web, which can call a few functions of our schema and nothing else,
    so a mistake here can't reach the rest of the project. */
const asWeb = <T>(q: (tx: postgres.TransactionSql) => PromiseLike<T>) =>
  sql.begin(async (tx) => { await tx`set local role las_palmas_web`; return await q(tx); });

const hashIp = async (ip: string) => (await asWeb((tx) => tx`select las_palmas.hash_ip(${ip}::text) as h`))[0].h as string;

async function requestHold(a: Record<string, unknown>) {
  try {
    const [r] = await asWeb((tx) => tx`select to_jsonb(h) as row from las_palmas.request_hold(
      ${a.p_court_number as number}::int, ${a.p_start as string}::timestamptz, ${a.p_name as string}::text,
      ${a.p_phone as string}::text, ${a.p_idempotency_key as string}::text, ${a.p_ip_hash as string | null}::text, ${a.p_minutes as number}::int) h`);
    return { data: r.row as HoldRow, error: null };
  } catch (e) {
    const err = e as { code?: string; message: string };
    if (!['23P01', 'P0429', '22023'].includes(err.code ?? '')) console.error('hold', err.code, err.message);
    return { data: null, error: { code: err.code, message: err.message } };
  }
}

/** Never logs who booked. A failed email never undoes a booking: it is on /recepcion either way. */
async function tellClub(b: Notice) {
  const to = (await asWeb((tx) => tx`select las_palmas.staff_email() as e`))[0].e as string | null;
  if (!to) return;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', signal: AbortSignal.timeout(4000),
    headers: { Authorization: `Bearer ${mailKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': b.code },
    body: JSON.stringify(noticeEmail(b, to)),
  });
  if (!r.ok) console.error('email', r.status);
}

async function stripe<T>(method: 'GET' | 'POST', path: string, form?: Record<string, string>, idempotencyKey?: string): Promise<T> {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method, signal: AbortSignal.timeout(15000), body: form ? new URLSearchParams(form) : undefined,
    headers: { Authorization: `Bearer ${stripeKey}`, 'Stripe-Version': '2026-02-25.clover', ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) },
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`stripe ${r.status} ${j?.error?.code ?? j?.error?.type ?? ''}`);
  return j as T;
}

const pay: PayDeps = {
  stripe,
  attach: (b, s) => asWeb((tx) => tx`select las_palmas.payment_attach(${b}::uuid, ${s}::text)`),
  sessionOf: async (b) => (await asWeb((tx) => tx`select las_palmas.payment_session(${b}::uuid) as s`))[0].s as string | null,
  release: (b) => asWeb((tx) => tx`select las_palmas.payment_release(${b}::uuid)`),
  done: async (b, s, mxn, pi) => (await asWeb((tx) => tx`select las_palmas.payment_done(${b}::uuid, ${s}::text, ${mxn}::numeric, ${pi}::text) as r`))[0].r as Paid,
  notify: mailKey ? tellClub : undefined,
};

Deno.serve(async (req) => {
  const url = new URL(req.url), op = url.searchParams.get('op');
  const cors = corsFor(req.headers.get('origin'), allowed);
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (stripeKey && ((req.method === 'POST' && op === 'stripe') || (req.method === 'GET' && op === 'paid'))) {
    const id = op === 'paid' ? url.searchParams.get('session') : (await req.json().catch(() => null))?.data?.object?.id;
    if (!isSession(id)) return json(400, { error: 'invalid' });
    try { const r = await settle(id, pay); return json(200, op === 'paid' ? r : { ok: true }); }
    catch (e) { console.error('settle', (e as Error).message); return json(500, { error: 'server' }); } // Stripe tries again later
  }
  if (req.method === 'GET') {
    return read(new URL(req.url).searchParams, corsFor(req.headers.get('origin'), allowed), {
      hours: () => asWeb((tx) => tx`select * from las_palmas.opening_hours()`),
      availability: (from, to) => asWeb((tx) => tx`select * from las_palmas.court_availability(${from}::timestamptz, ${to}::timestamptz)`),
      next: (from, days) => asWeb((tx) => tx`select * from las_palmas.next_free_slot(${from}::timestamptz, ${days}::int)`),
    });
  }
  if (req.method === 'POST') {
    const body = await req.clone().json().catch(() => null) as Record<string, unknown> | null;
    if (body?.op === 'release') {
      if (!stripeKey || !isUuid(body.booking)) return json(400, { error: 'invalid' });
      try { await giveUp(body.booking, pay); return json(200, { ok: true }); }
      catch (e) { console.error('release', (e as Error).message); return json(500, { error: 'server' }); }
    }
    if (body?.op === 'staff') {
      return staff(body, corsFor(req.headers.get('origin'), allowed), {
        list: (key, from, to) => asWeb((tx) => tx`select * from las_palmas.staff_bookings(${key}::text, ${from}::timestamptz, ${to}::timestamptz)`),
        cancel: async (key, code) => (await asWeb((tx) => tx`select las_palmas.staff_cancel(${key}::text, ${code}::text) as ok`))[0].ok as boolean,
        block: async (key, court, start, name, minutes) => (await asWeb((tx) => tx`select las_palmas.staff_block(${key}::text, ${court}::int, ${start}::timestamptz, ${name}::text, ${minutes}::int) as code`))[0].code as string,
        stripeSetup: stripeKey ? () => setupWebhook(`${Deno.env.get('SUPABASE_URL')}/functions/v1/las-palmas-booking?op=stripe`, pay) : undefined,
      });
    }
  }
  return handle(req, {
    rpc: requestHold,
    hashIp,
    notify: mailKey ? tellClub : undefined,
    pay: stripeKey ? (b, site) => openCheckout(b, site, pay) : undefined,
    allowedOrigins: allowed,
  });
});
