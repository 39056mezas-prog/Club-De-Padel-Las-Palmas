# Padel Tournament Platform

| Area | State |
|---|---|
| Tournament engine (`src/engine`, pure TypeScript) | ✅ 61 tests |
| Database schema, RLS, constraints (`supabase/migrations`, 3 migrations) | ✅ 35 asserting checks, verified on local Supabase (PG 17) |
| Trusted backend services (`src/server`) + edge function (`supabase/functions/tournament-ops`) | ✅ 46 integration tests on local Supabase; edge function under Deno 11/11 via `supabase functions serve` |
| Round generation via backend (preview → generate, regenerate unplayed) | ✅ Americano, Mexicano, fixed teams |
| React UI, i18n catalog (en/es) | ⏳ not started |

What was verified, what was fixed and what is still unverified: **docs/VERIFICATION.md**.
Setting up Git, local Supabase, dev and prod: **docs/SETUP.md**. Design: **docs/ARCHITECTURE.md**.

## Run

```bash
bun test ./tests/americano.test.ts ./tests/defects.test.ts ./tests/hardening.test.ts ./tests/scoring-rankings.test.ts ./tests/mexicano-subs-knockout.test.ts   # engine (or `npm test` on Node 22.18+)
npm run typecheck
npm run simulate            # Americano 16p/4c -> top 8 -> pairs -> bracket -> champion
bun test                    # backend integration tests (needs Postgres; PADEL_TEST_DB_URL, see SETUP)
bun scripts/edge-smoke.ts   # the deployed edge function under Deno, against local Supabase
bun scripts/db-checks.ts    # database rules against local Supabase (rolled back)
bash scripts/test-db.sh     # same checks on a throwaway local Postgres (Linux/macOS)
```

## Structure

```
src/engine/            pure tournament logic (no I/O)
  formats/americano.ts mexicano.ts roundrobin.ts fixedTeam.ts
  scoring.ts rankings.ts knockout.ts substitutions.ts history.ts rng.ts types.ts
src/server/            trusted backend: one DB transaction per operation
  rounds.ts            preview / generate / regenerate rounds and matches
  results.ts           submit / confirm / reject / correct / void results
  substitutions.ts     manual, temporary, waitlist and ranking-based replacements
  bracket.ts           knockout creation and winner advancement
  standings.ts         official standings from confirmed results only (snapshots)
  tournaments.ts       rule changes with impact check + versioning
  access.ts http.ts config.ts db.ts
supabase/migrations/   schema (1: core, 2: trusted backend hardening, 3: schedule generation)
supabase/functions/tournament-ops/   edge function entry (Deno)
supabase/tests/        auth stub for plain Postgres + asserting DB checks
tests/                 engine tests (node:test)
tests/integration/     backend tests (bun:test, real Postgres)
scripts/               simulate, db checks, function sync
```

Tests use `node:test` (engine) and `bun:test` (integration) because the build environment had no npm access;
both APIs map directly onto Vitest when the web app is added.
