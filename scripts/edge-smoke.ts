// End-to-end check of the `tournament-ops` edge function running under Deno in the LOCAL Supabase stack:
// real Auth users and tokens, the real API gateway, postgres.js inside the function, the real database.
//
// Usage (local Supabase running, migrations applied, `bun scripts/sync-functions.ts` done):
//   bun scripts/edge-smoke.ts
// Only talks to 127.0.0.1. Leaves one tournament named "Edge smoke <time>" so you can inspect it in Studio.
import { SQL } from 'bun';

const results: [string, boolean, string][] = [];
const check = (name: string, ok: boolean, detail = '') => {
  results.push([name, ok, detail]);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
};

// ---- local endpoints and keys from `supabase status` ----
const status = Bun.spawnSync(['supabase', 'status', '-o', 'json'], { stderr: 'pipe' });
let st: Record<string, string> = {};
try {
  st = JSON.parse(status.stdout.toString());
} catch {
  console.error('Could not read `supabase status -o json`. Is local Supabase running (supabase start)?');
  process.exit(1);
}
const API = st.API_URL ?? 'http://127.0.0.1:54321';
const PUBLISHABLE = st.PUBLISHABLE_KEY ?? st.ANON_KEY;
const SECRET = st.SECRET_KEY ?? st.SERVICE_ROLE_KEY;
const DB_URL = st.DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
if (!API.includes('127.0.0.1') && !API.includes('localhost')) {
  console.error(`Refusing to run against a non-local API (${API}).`);
  process.exit(1);
}
if (!PUBLISHABLE || !SECRET) {
  console.error('Could not find the local publishable/secret keys in `supabase status`.');
  process.exit(1);
}

// ---- two real users (organizer + outsider) through Supabase Auth ----
async function makeUser(label: string): Promise<{ id: string; token: string }> {
  const email = `edge-smoke-${label}-${Date.now()}@example.test`;
  const password = crypto.randomUUID();
  const created = await fetch(`${API}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: SECRET, authorization: `Bearer ${SECRET}`, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  if (!created.ok) throw new Error(`create user failed: ${created.status} ${await created.text()}`);
  const login = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: PUBLISHABLE, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await login.json();
  if (!login.ok) throw new Error(`login failed: ${login.status} ${JSON.stringify(body)}`);
  return { id: body.user.id, token: body.access_token };
}

const call = async (path: string, body: unknown, token?: string) => {
  const res = await fetch(`${API}/functions/v1/tournament-ops${path}`, {
    method: 'POST',
    headers: { apikey: PUBLISHABLE, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  let json: any = null;
  const text = await res.text();
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 300) }; }
  return { status: res.status, json };
};

const db = new SQL(DB_URL, { max: 2 });
try {
  const organizer = await makeUser('organizer');
  const outsider = await makeUser('outsider');
  check('Auth: real users created and signed in', !!organizer.token && !!outsider.token);

  // ---- a small Americano: 8 players, 2 courts, 2 rounds ----
  const tournamentId = crypto.randomUUID();
  const config = {
    scoring: { mode: 'points_total', total: 24 },
    ranking: { primary: 'points', tiebreakers: ['wins', 'point_diff', 'head_to_head'], rankingPoints: { win: 3, draw: 1, loss: 0, walkoverLoss: 0 }, restCompensation: 'none' },
    substitutions: { allowedMethods: ['manual'], allowedPolicies: ['keep_with_original'] },
    schedule: { rounds: 2 },
  };
  await db`insert into tournaments (id, owner_id, name, format, status, visibility, config)
           values (${tournamentId}, ${organizer.id}, ${'Edge smoke ' + new Date().toISOString().slice(0, 16)}, 'americano', 'registration', 'public', ${JSON.stringify(config)}::text::jsonb)`;
  for (let i = 1; i <= 8; i++) {
    const [p] = await db`insert into players (owner_id, display_name) values (${organizer.id}, ${'Smoke player ' + i + ' ' + tournamentId.slice(0, 4)}) returning id`;
    await db`insert into tournament_participants (tournament_id, player_id) values (${tournamentId}, ${p.id})`;
  }
  for (let c = 1; c <= 2; c++) await db`insert into courts (tournament_id, number) values (${tournamentId}, ${c})`;

  // ---- the function, through the gateway ----
  const noToken = await call('/rounds/preview', { tournamentId });
  check('No token is rejected', noToken.status === 401, `HTTP ${noToken.status}`);

  const preview = await call('/rounds/preview', { tournamentId }, organizer.token);
  check('Preview runs in Deno and returns 2 rounds', preview.status === 200 && preview.json?.data?.rounds?.length === 2, `HTTP ${preview.status} ${preview.status !== 200 ? JSON.stringify(preview.json) : ''}`);

  const outsiderTry = await call('/rounds/generate', { tournamentId, idempotencyKey: crypto.randomUUID(), expectedRoundCount: 0 }, outsider.token);
  check('Outsider cannot generate', outsiderTry.status === 403, `HTTP ${outsiderTry.status}`);

  const key = crypto.randomUUID();
  const gen = await call('/rounds/generate', { tournamentId, idempotencyKey: key, expectedRoundCount: 0 }, organizer.token);
  check('Generate creates 2 rounds x 2 matches', gen.status === 200 && gen.json?.data?.rounds?.length === 2 && gen.json.data.rounds.every((r: any) => r.matches.length === 2),
    `HTTP ${gen.status} ${gen.status !== 200 ? JSON.stringify(gen.json) : ''}`);

  const replay = await call('/rounds/generate', { tournamentId, idempotencyKey: key, expectedRoundCount: 0 }, organizer.token);
  check('Same request again is replayed, not duplicated', replay.status === 200 && replay.json?.data?.replayed === true, `HTTP ${replay.status}`);

  const stale = await call('/rounds/generate', { tournamentId, idempotencyKey: crypto.randomUUID(), expectedRoundCount: 0 }, organizer.token);
  check('A stale second request is refused', stale.status === 409, `HTTP ${stale.status} ${stale.json?.error?.code ?? ''}`);

  const [rounds] = await db`select count(*)::int as n from rounds where tournament_id = ${tournamentId}`;
  const [matches] = await db`select count(*)::int as n from matches where tournament_id = ${tournamentId}`;
  check('Database holds exactly 2 rounds and 4 matches', rounds.n === 2 && matches.n === 4, `${rounds.n} rounds, ${matches.n} matches`);

  // ---- a score through the function (postgres.js transaction + standings) ----
  const matchId = gen.json?.data?.rounds?.[0]?.matches?.[0]?.matchId;
  if (matchId) {
    const [m] = await db`select version from matches where id = ${matchId}`;
    const score = await call('/results/submit', { matchId, score: { a: 15, b: 9 }, idempotencyKey: crypto.randomUUID(), expectedVersion: m.version }, organizer.token);
    check('Score confirmed through the function', score.status === 200 && score.json?.data?.status === 'confirmed', `HTTP ${score.status} ${score.status !== 200 ? JSON.stringify(score.json) : ''}`);
    const bad = await call('/results/submit', { matchId: gen.json.data.rounds[0].matches[1].matchId, score: { a: 15, b: 10 }, idempotencyKey: crypto.randomUUID(), expectedVersion: 1 }, organizer.token);
    check('Invalid score rejected by the server', bad.status === 422 && bad.json?.error?.code === 'score.total_mismatch', `HTTP ${bad.status}`);
    const [snap] = await db`select count(*)::int as n from standings_snapshots where tournament_id = ${tournamentId}`;
    check('Official standings snapshot written', snap.n === 1);
  }
  console.log(`\nTournament left for inspection in Studio: ${tournamentId}`);
} catch (e) {
  check('Smoke test ran to completion', false, (e as Error).message);
} finally {
  await db.close();
}

const failed = results.filter((r) => !r[1]).length;
console.log(`\nEDGE SMOKE: ${results.length - failed}/${results.length} passed`);
if (failed && results.some((r) => r[0].startsWith('Preview') && !r[1])) {
  console.log('Hint: if the function is not reachable, run `supabase functions serve tournament-ops` in another terminal and retry.');
}
process.exitCode = failed ? 1 : 0;
