import { test } from 'node:test';
import assert from 'node:assert/strict';
import { staff, type StaffDb } from '../supabase/functions/las-palmas-booking/staff.ts';

const key = 'k'.repeat(32);
const db = (over: Partial<StaffDb> = {}): StaffDb => ({ list: async () => [], cancel: async () => true, block: async () => 'LP-ABC123', ...over });
const boom = (code: string) => async () => { throw Object.assign(new Error('secret detail'), { code }); };

test('a short or missing key never reaches the database', async () => {
  let hit = false;
  const d = db({ list: async () => { hit = true; return []; } });
  assert.equal((await staff({ action: 'list', from: '2026-12-01', to: '2026-12-02' }, {}, d)).status, 403);
  assert.equal((await staff({ key: 'short', action: 'list', from: '2026-12-01', to: '2026-12-02' }, {}, d)).status, 403);
  assert.equal(hit, false);
});
test('list, cancel and block check their input', async () => {
  const s = async (b: Record<string, unknown>, d = db()) => (await staff({ key, ...b }, {}, d)).status;
  assert.equal(await s({ action: 'list', from: '2026-12-01', to: '2026-12-02' }), 200);
  assert.equal(await s({ action: 'list', from: '2026-01-01', to: '2026-12-02' }), 400);
  assert.equal(await s({ action: 'cancel', code: 'LP-ABC123' }), 200);
  assert.equal(await s({ action: 'cancel', code: '%' }), 400);
  assert.equal(await s({ action: 'cancel', code: 'LP-ABC123' }, db({ cancel: async () => false })), 404);
  assert.equal(await s({ action: 'block', court_number: 2, start: '2026-12-01T18:00:00Z' }), 201);
  assert.equal(await s({ action: 'block', court_number: '2', start: '2026-12-01T18:00:00Z' }), 400);
  assert.equal(await s({ action: 'block', court_number: 2, start: '2026-12-01T18:00:00Z', minutes: 'x' }), 400);
  assert.equal(await s({ action: 'drop' }), 400);
});
test('database refusals keep their meaning and leak nothing', async () => {
  const b = { key, action: 'cancel', code: 'LP-ABC123' };
  assert.equal((await staff(b, {}, db({ cancel: boom('42501') }))).status, 403);
  assert.equal((await staff(b, {}, db({ cancel: boom('23P01') }))).status, 409);
  const r = await staff(b, {}, db({ cancel: boom('XX000') }));
  assert.equal(r.status, 500);
  assert.doesNotMatch(await r.text(), /secret/);
});
