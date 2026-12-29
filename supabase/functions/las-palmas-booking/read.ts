/* The public reads of las-palmas-booking. No Deno or database imports, so `node --test` can run it. */
export interface Reads {
  hours: () => PromiseLike<unknown>;
  availability: (from: string, to: string) => PromiseLike<unknown>;
  next: (from: string, days: number) => PromiseLike<unknown>;
}

const DAY = 86_400_000;
const date = (v: string | null) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v) : null);

export async function read(q: URLSearchParams, cors: Record<string, string>, db: Reads): Promise<Response> {
  const json = (status: number, body: unknown, cache = 'no-store') =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': cache } });
  const from = date(q.get('from'));
  try {
    switch (q.get('op')) {
      case 'hours':
        return json(200, await db.hours(), 'public, max-age=300');
      case 'availability': {
        const to = date(q.get('to'));
        if (!from || !to || to <= from || +to - +from > 32 * DAY) return json(400, { error: 'invalid', field: 'range' });
        return json(200, await db.availability(from.toISOString(), to.toISOString()));
      }
      case 'next': {
        const days = Number(q.get('days') ?? 7);
        if (!from || !Number.isInteger(days) || days < 1 || days > 60) return json(400, { error: 'invalid', field: 'from' });
        return json(200, await db.next(from.toISOString(), days));
      }
      default:
        return json(400, { error: 'invalid', field: 'op' });
    }
  } catch (e) {
    console.error('read', e);
    return json(500, { error: 'server' });
  }
}
