/* The staff page's requests (/recepcion). No Deno or database imports, so `node --test` can run it.
   The key is checked in the database, inside each function, before anything is read or written. */
export interface StaffDb {
  list: (key: string, from: string, to: string) => PromiseLike<unknown>;
  cancel: (key: string, code: string) => PromiseLike<boolean>;
  block: (key: string, court: number, start: string, name: string, minutes: number) => PromiseLike<string>;
  stripeSetup?: () => Promise<string>;
}

const iso = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);

export async function staff(b: Record<string, unknown>, cors: Record<string, string>, db: StaffDb): Promise<Response> {
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  const key = b.key;
  if (typeof key !== 'string' || key.length < 20 || key.length > 100) return json(403, { error: 'forbidden' });
  try {
    switch (b.action) {
      case 'list': {
        const from = iso(b.from), to = iso(b.to);
        if (!from || !to || to <= from || Date.parse(to) - Date.parse(from) > 32 * 86_400_000) return json(400, { error: 'invalid', field: 'range' });
        return json(200, await db.list(key, from, to));
      }
      case 'cancel':
        if (typeof b.code !== 'string' || !/^LP-[A-Z0-9]{6}$/.test(b.code)) return json(400, { error: 'invalid', field: 'code' });
        return (await db.cancel(key, b.code)) ? json(200, { ok: true }) : json(404, { error: 'not_found' });
      case 'block': {
        const start = iso(b.start);
        if (!start || !Number.isInteger(b.court_number) || !Number.isInteger(b.minutes ?? 90)) return json(400, { error: 'invalid', field: 'block' });
        return json(201, { code: await db.block(key, b.court_number as number, start, typeof b.name === 'string' ? b.name : '', (b.minutes ?? 90) as number) });
      }
      case 'stripe_setup': { // run once after the Stripe key is stored
        const now = new Date().toISOString();
        await db.list(key, now, now); // fails with 42501 on a wrong key
        return db.stripeSetup ? json(200, { webhook: await db.stripeSetup() }) : json(503, { error: 'no_key' });
      }
      default:
        return json(400, { error: 'invalid', field: 'action' });
    }
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === '42501') return json(403, { error: 'forbidden' });
    if (code === '23P01') return json(409, { error: 'taken' });
    if (code === '22023') return json(400, { error: 'invalid' });
    console.error('staff', code, (e as Error).message);
    return json(500, { error: 'server' });
  }
}
