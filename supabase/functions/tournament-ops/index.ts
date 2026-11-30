// Supabase Edge Function: the only writer of official tournament state.
// Routes (POST, JSON body, `Authorization: Bearer <user access token>`):
//   /tournament-ops/results/submit   staff: enter+confirm; player: submit for review (if enabled)
//   /tournament-ops/results/confirm  staff confirms a player submission
//   /tournament-ops/results/reject   staff rejects a submission
//   /tournament-ops/results/void     owner/admin voids a confirmed result
//   /tournament-ops/substitutions    owner/admin applies a substitution
//   /tournament-ops/knockout         owner/admin creates the knockout bracket
//   /tournament-ops/config           owner/admin changes rules (impact check, then acknowledge)
//   /tournament-ops/rounds/preview   staff previews the next rounds (writes nothing)
//   /tournament-ops/rounds/generate  owner/admin generates rounds and matches (idempotent, all-or-nothing)
//
// The shared engine + service code is copied into ../_shared by `bun scripts/sync-functions.ts`
// (run it before `supabase functions serve` / `deploy`).
import postgres from 'npm:postgres@3.4.5';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handleRequest } from '../_shared/server/http.ts';

// SUPABASE_DB_URL / SUPABASE_URL / SUPABASE_ANON_KEY are provided to every edge function by Supabase.
// prepare:false keeps it compatible with the transaction pooler.
const env = (...names: string[]) => names.map((n) => Deno.env.get(n)).find((v) => v) ?? '';
// PADEL_DB_URL is a LOCAL-ONLY override (supabase/functions/.env): under `supabase start` on Windows the injected
// SUPABASE_DB_URL points at a container hostname the function cannot resolve (ENOTFOUND supabase_db_<project>).
// Never set it in a hosted project, where SUPABASE_DB_URL is correct.
const dbUrl = env('PADEL_DB_URL', 'SUPABASE_DB_URL');
const apiUrl = env('SUPABASE_URL');
// Newer projects expose a publishable key; older ones the anon key. Either can verify user tokens.
const apiKey = env('SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY');
if (!dbUrl || !apiUrl || !apiKey) console.error('tournament-ops: missing SUPABASE_DB_URL, SUPABASE_URL or SUPABASE_ANON_KEY');
const sql = postgres(dbUrl, { prepare: false, max: 3 });
const auth = createClient(apiUrl, apiKey, { auth: { persistSession: false } });

Deno.serve((req) =>
  handleRequest(req, {
    sql: sql as any,
    verifyUser: async (token) => (await auth.auth.getUser(token)).data.user?.id ?? null,
    allowedOrigin: Deno.env.get('PADEL_ALLOWED_ORIGIN') ?? '*',
    log: (msg, err) => console.error(msg, err),
  }),
);
