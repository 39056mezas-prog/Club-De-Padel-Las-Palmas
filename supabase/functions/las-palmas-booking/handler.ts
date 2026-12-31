/* booking-hold — anonymous court holds for the website.
   Pure request handling: no Deno or Supabase imports, so it runs under `node --test` too.
   index.ts wires it to Deno.serve, the service-role client and the staff notification. */

export interface HoldInput { court_number: number; start: string; name: string; phone: string; idempotency_key: string; website?: string; minutes?: number }
export interface HoldRow {
  id: string; code: string | null; club_court_id: string; during: string; status: string;
  hold_expires_at: string | null; contact_name: string | null; contact_phone: string | null; created_at: string; price_mxn?: number | null;
}
export interface Deps {
  rpc: (args: Record<string, unknown>) => Promise<{ data: HoldRow | null; error: { code?: string; message: string } | null }>;
  hashIp: (ip: string) => Promise<string>;
  notify?: (b: { code: string; court: number; start: string; end: string; name: string; phone: string }) => Promise<void>;
  /** Opens the card page for a hold that has a price, and answers its address. */
  pay?: (b: { id: string; code: string; court: number; start: string; end: string; mxn: number }, site: string) => Promise<string>;
  allowedOrigins: string[];
}

const json = (status: number, body: unknown, cors: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

export function corsFor(origin: string | null, allowed: string[]): Record<string, string> {
  const ok = !!origin && (allowed.includes('*') || allowed.includes(origin) || /^https:\/\/padelpalmas[-a-z0-9]*\.vercel\.app$/.test(origin) || /^http:\/\/localhost:\d+$/.test(origin));
  return {
    'Access-Control-Allow-Origin': ok ? origin! : allowed[0] ?? 'null',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

/** "[2026-12-01 10:00:00-08,2026-12-01 11:30:00-08)" → ISO start/end */
export function parseRange(r: string): [string, string] {
  const m = /^[[(]"?([^",]+)"?,"?([^",)\]]+)"?[)\]]$/.exec(r.trim());
  if (!m) throw new Error(`bad range ${r}`);
  // Postgres writes offsets as +00 or -08; JS wants +00:00
  const iso = (v: string) => new Date(v.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00')).toISOString();
  return [iso(m[1]), iso(m[2])];
}

export function validate(b: unknown): HoldInput | string {
  if (!b || typeof b !== 'object') return 'body';
  const x = b as Record<string, unknown>;
  if (!Number.isInteger(x.court_number) || (x.court_number as number) < 1 || (x.court_number as number) > 50) return 'court_number';
  if (typeof x.start !== 'string' || Number.isNaN(Date.parse(x.start))) return 'start';
  if (typeof x.name !== 'string' || x.name.trim().length < 2 || x.name.length > 80) return 'name';
  if (typeof x.phone !== 'string' || x.phone.replace(/\D/g, '').length < 10 || x.phone.length > 30) return 'phone';
  if (typeof x.idempotency_key !== 'string' || x.idempotency_key.length < 8 || x.idempotency_key.length > 80) return 'idempotency_key';
  if (x.minutes !== undefined && (!Number.isInteger(x.minutes) || (x.minutes as number) < 30 || (x.minutes as number) > 240)) return 'minutes';
  return x as unknown as HoldInput;
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const cors = corsFor(req.headers.get('origin'), deps.allowedOrigins);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' }, cors);

  let body: unknown;
  try { body = await req.json(); } catch { return json(400, { error: 'invalid_json' }, cors); }
  // honeypot: bots fill every field. Answer like a success so they move on; nothing is stored.
  if (body && typeof body === 'object' && (body as { website?: unknown }).website) return json(202, { status: 'received' }, cors);

  const input = validate(body);
  if (typeof input === 'string') return json(400, { error: 'invalid', field: input }, cors);

  // Supabase rewrites x-forwarded-for: a made-up address sent by the caller was ignored (tested December 29, 2026)
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('cf-connecting-ip') || '';
  const { data, error } = await deps.rpc({
    p_court_number: input.court_number, p_start: input.start, p_name: input.name.trim(),
    p_phone: input.phone, p_idempotency_key: input.idempotency_key, p_ip_hash: ip ? await deps.hashIp(ip) : null,
    p_minutes: input.minutes ?? 90, // a page opened before the lengths existed sells 90 minutes
  });

  if (error) {
    if (error.code === '23P01' || /slot taken|exclusion|no_overlap/i.test(error.message)) return json(409, { error: 'taken' }, cors);
    if (error.code === 'P0429') return json(429, { error: 'rate_limited' }, cors);
    if (error.code === '22023') return json(400, { error: 'invalid', detail: error.message }, cors);
    return json(500, { error: 'server' }, cors);
  }
  if (!data) return json(500, { error: 'server' }, cors);

  const [during_start, during_end] = parseRange(data.during);
  // a hold with a price waits for the card; the club hears about it once it is paid
  const toPay = data.status === 'held' && !!data.price_mxn;
  let checkout_url: string | undefined;
  if (toPay) {
    if (!deps.pay) return json(503, { error: 'payment' }, cors);
    try { checkout_url = await deps.pay({ id: data.id, code: data.code ?? '', court: input.court_number, start: during_start, end: during_end, mxn: data.price_mxn! }, cors['Access-Control-Allow-Origin']); }
    catch (e) { console.error('pay', (e as Error).message); return json(502, { error: 'payment' }, cors); }
  }
  if (!toPay && deps.notify && data.code && Date.now() - Date.parse(data.created_at) < 60_000) {
    // first time we see this hold (not an idempotent replay): tell the club
    try { await deps.notify({ code: data.code, court: input.court_number, start: during_start, end: during_end, name: data.contact_name ?? '', phone: data.contact_phone ?? '' }); } catch { /* never fail a hold on a notification */ }
  }
  return json(201, {
    id: data.id, code: data.code, club_court_id: `c${input.court_number}`, during_start, during_end,
    status: data.status, hold_expires_at: data.hold_expires_at, contact_name: data.contact_name,
    contact_phone: data.contact_phone, created_at: data.created_at, source: 'web', ...(checkout_url ? { checkout_url } : {}),
  }, cors);
}
