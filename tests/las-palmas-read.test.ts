import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read, type Reads } from '../supabase/functions/las-palmas-booking/read.ts';

const db = (over: Partial<Reads> = {}): Reads => ({ hours: async () => [{ weekday: 1 }], availability: async () => [], next: async () => [], ...over });
const get = (q: string, d = db()) => read(new URLSearchParams(q), {}, d);

test('hours are public and may be cached', async () => {
  const r = await get('op=hours');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('cache-control')!, /max-age/);
});
test('availability needs a sane window and is never cached', async () => {
  assert.equal((await get('op=availability')).status, 400);
  assert.equal((await get('op=availability&from=2026-12-02&to=2026-12-01')).status, 400);
  assert.equal((await get('op=availability&from=2026-01-01&to=2026-12-01')).status, 400);
  const r = await get('op=availability&from=2026-12-01&to=2026-12-02');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-store');
});
test('next checks its days; unknown ops and database errors do not leak', async () => {
  assert.equal((await get('op=next&from=2026-12-01&days=900')).status, 400);
  assert.equal((await get('op=drop')).status, 400);
  const r = await get('op=hours', db({ hours: async () => { throw new Error('secret detail'); } }));
  assert.equal(r.status, 500);
  assert.doesNotMatch(await r.text(), /secret/);
});
