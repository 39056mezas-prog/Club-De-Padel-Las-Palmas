/* las-palmas-booking: the only door between the website and the `las_palmas` schema.
     GET  ?op=hours                     opening hours
     GET  ?op=availability&from=&to=    taken ranges, never who booked
     GET  ?op=next&from=&days=          next free slot and the courts free then
     POST                               hold a court (rules in las_palmas.request_hold)
   It is public on purpose (visitors have no account), so it is deployed without JWT checks: every
   input is validated here and in the database, and holds are limited per phone and per IP.
   SUPABASE_DB_URL comes from the platform. Optional secrets: ALLOWED_ORIGINS, STAFF_WEBHOOK_URL. */
import postgres from 'npm:postgres@3.4.5';
import { corsFor, handle, type HoldRow } from './handler.ts';
import { read } from './read.ts';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 3 });
const webhook = Deno.env.get('STAFF_WEBHOOK_URL');
const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? 'https://padelpalmas.vercel.app').split(',').map((s) => s.trim()).filter(Boolean);

/** Every query runs as las_palmas_web, which can call five functions of our schema and nothing else,
    so a mistake here can't reach the rest of the project. */
const asWeb = <T>(q: (tx: postgres.TransactionSql) => PromiseLike<T>) =>
  sql.begin(async (tx) => { await tx`set local role las_palmas_web`; return await q(tx); });

const hashIp = async (ip: string) => (await asWeb((tx) => tx`select las_palmas.hash_ip(${ip}::text) as h`))[0].h as string;

async function requestHold(a: Record<string, unknown>) {
  try {
    const [r] = await asWeb((tx) => tx`select to_jsonb(h) as row from las_palmas.request_hold(
      ${a.p_court_number as number}::int, ${a.p_start as string}::timestamptz, ${a.p_name as string}::text,
      ${a.p_phone as string}::text, ${a.p_idempotency_key as string}::text, ${a.p_ip_hash as string | null}::text) h`);
    return { data: r.row as HoldRow, error: null };
  } catch (e) {
    const err = e as { code?: string; message: string };
    if (!['23P01', 'P0429', '22023'].includes(err.code ?? '')) console.error('hold', err.code, err.message);
    return { data: null, error: { code: err.code, message: err.message } };
  }
}

Deno.serve((req) => {
  if (req.method === 'GET') {
    return read(new URL(req.url).searchParams, corsFor(req.headers.get('origin'), allowed), {
      hours: () => asWeb((tx) => tx`select * from las_palmas.opening_hours()`),
      availability: (from, to) => asWeb((tx) => tx`select * from las_palmas.court_availability(${from}::timestamptz, ${to}::timestamptz)`),
      next: (from, days) => asWeb((tx) => tx`select * from las_palmas.next_free_slot(${from}::timestamptz, ${days}::int)`),
    });
  }
  return handle(req, {
    rpc: requestHold,
    hashIp,
    notify: webhook ? async (b) => { await fetch(webhook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); } : undefined,
    allowedOrigins: allowed,
  });
});
