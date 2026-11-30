# Verification log

Date: 2026-10-25. Everything below was run from a clean copy of the project in the build environment
(Linux, Node 22.23, Bun 1.4.4, PostgreSQL 16.15). "Reported" = claimed in an earlier turn; "verified" = re-run here.

## Phase A — existing work

| Item | Result |
|---|---|
| Your folder vs. delivered ZIP | 23/23 files byte-identical (SHA-256). Project root is `C:\proyectopadel\padel\padel` (nested). |
| 34 engine tests (reported) | **Verified**: 34/34 pass on your copy. |
| Typecheck, simulation | **Verified**. |
| 14 database checks (reported) | **Reproduced** against a freshly created database, but they were *not* real tests: the script never failed (exit 0) whatever the outcome; results were judged by reading the output. Replaced by 32 asserting checks. |
| Schema reproducibility | Migrations apply cleanly to an empty Postgres 16 with a Supabase-compatible `auth` stub. Not yet run on the real Supabase stack (see "Not verified"). |

## Issues found and fixed (each demonstrated by a failing test first)

| # | Issue | Severity | Fix |
|---|---|---|---|
| 1 | Staff clients could write `matches`, `match_participants`, `rounds`, `standings_snapshots`, `substitutions` directly through the API (no validation, no audit). | High | Migration 2 removes all client write policies on official tables. |
| 2 | `confirm_match_result()` was callable by any staff user with any non-negative score: format rules not enforced server-side. | High | Function dropped; all result writes go through the backend service, which validates with the engine. |
| 3 | Public visitors could never see results: an unqualified `status` in the RLS policy referred to the match, not the result. | Medium | Policy rewritten with qualified columns. |
| 4 | Rules (`config`) changeable directly, no history: old rankings unexplainable after a change. | Medium | Trigger-enforced versioning + append-only history; changes only via backend with impact check. |
| 5 | Knockout matches accepted draws (12–12). | High | `requireWinner` for knockout scoring. |
| 6 | 3 groups → knockout: teams from the same group met in round 1. | Medium | Tier-preserving swaps after seeding. |
| 7 | Round robin with fewer courts than matches put two matches on one court at the same time (and would violate the DB constraint). | Medium | Rounds split into time slots. |
| 8 | Unavailable (late) players were recorded as resting, so they would earn rest compensation. | Medium | Separate `unavailable` list in the engine and `round_byes.reason` in the DB. |
| 9 | Rest compensation counted rests in rounds not yet played. | Medium | Only rests in finished rounds count. |
| 10 | No warning when total-points ranking disadvantages players with fewer matches. | Feature gap | `rankings.unequal_participation` warning. |
| 11 | A completed tournament could not have even an admin correction. | Medium | Owner/admin corrections allowed after completion (with reason); new results still blocked. |
| 12 | Rests were not stored at all. | Medium | `round_byes` table, mutually exclusive with being on court (trigger). |
| 13 | (new code, caught by its own test) The "qualification changed" warning counted withdrawn players as still qualified. | Medium | Withdrawn players are skipped when computing the top N. |

Behaviour change to note: `RoundPlan.resting` no longer includes unavailable players (they are in `RoundPlan.unavailable`).
Two existing test assertions were updated accordingly; no other existing test changed.

## Test suites now

| Suite | Command | Result |
|---|---|---|
| Engine unit tests | `npm test` | 61/61 pass |
| Typecheck | `npm run typecheck` | clean |
| Database checks (asserting, rolled back) | `bash scripts/test-db.sh` or `bun scripts/db-checks.ts <url>` | 32/32 pass; confirmed to exit 1 when migration 2 is missing |
| Backend integration (real Postgres, concurrent connections) | `bun test` | 22/22 pass |

## Verified on the real Supabase stack (your PC, 2026-10-25)

Windows 11, Docker 27.2, Supabase CLI 2.122.0, Supabase Postgres 17.11, Bun 1.4.4, via `scripts/setup-db.ps1`:

| Step | Result |
|---|---|
| `supabase start` / `supabase db reset`: both migrations applied | PASS |
| Database checks against Supabase's own `auth` schema and roles | 32/32 PASS |
| Backend integration tests against local Supabase Postgres 17 | 22/22 PASS |

## Still not verified

- **Edge function under Deno** (`supabase/functions/tournament-ops/index.ts`): the handler it calls is fully tested
  under Bun, but the Deno entry point, `postgres.js` driver and `supabase-js` token check have not been executed.
- A first `supabase db reset` on a fresh install failed once with `error running container: exit 1` while
  initialising Supabase's internal schema (before any project migration ran); the next run succeeded.
  `setup-db.ps1` no longer runs `db reset` (`supabase start` applies migrations); use `-Fresh` to rebuild.

## Milestone: round generation through the backend (2026-10-26)

### Environment A: build environment (this is where the new code was developed)
Linux, Bun 1.4.4, PostgreSQL 16.15 (with the Supabase `auth` stub), Deno 2.9.8, TypeScript 5.

| Command | Result |
|---|---|
| `bun test ./tests/americano.test.ts ./tests/defects.test.ts ./tests/hardening.test.ts ./tests/scoring-rankings.test.ts ./tests/mexicano-subs-knockout.test.ts` | 61/61 pass |
| `deno test --no-check -A tests/<each engine test file>` | 61/61 pass (engine runs unchanged under the Deno runtime) |
| `deno check supabase/functions/_shared/server/index.ts supabase/functions/_shared/engine/index.ts` (after `bun scripts/sync-functions.ts`) | clean: all code bundled into the edge function typechecks under Deno |
| `bash scripts/test-db.sh` (fresh Postgres, migrations 1–3) | 35/35 database checks pass |
| `bun test` (integration: results, operations, rounds) | 46/46 pass (22 existing + 24 new) |
| `tsc -p .` | clean |

Mutation check: removing the stale-schedule guard makes the "stale" and "concurrent generation" tests fail;
removing the Mexicano "previous round finished" guard makes the Mexicano test fail. Restored code: 24/24.

### Environment B: your PC (real Supabase stack) — run 2026-10-25 22:20
Windows 11, PowerShell 5.1, Docker 27.2, Supabase CLI 2.122.0, Supabase Postgres 17, Bun 1.4.4.
Command: `powershell -ExecutionPolicy Bypass -File scripts\setup-db.ps1` (no `-Fresh`; existing data kept).

| Step | Result |
|---|---|
| `supabase migration up --local`: migration 3 applied, `migration list` shows 1, 2, 3 | PASS |
| Database checks (`bun scripts/db-checks.ts`) against Supabase's own auth schema and roles | 35/35 PASS |
| Integration tests (`bun test`) on local Supabase Postgres 17 | 46/46 PASS |
| Engine tests (`bun test ./tests/*.test.ts` files) | 61/61 PASS |
| Edge function under Deno via `supabase functions serve tournament-ops` (`bun scripts/edge-smoke.ts`): real Auth users, gateway JWT check, preview, generate, replay, stale refusal, outsider 403, score confirm, invalid score 422, standings snapshot | **11/11 PASS** |

**Issue 1 — resolved.** Under plain `supabase start` (without `functions serve`) every authenticated call
returned HTTP 500. `docker logs supabase_edge_runtime_padel` showed `getaddrinfo ENOTFOUND supabase_db_padel`:
the database address local Supabase injects (`SUPABASE_DB_URL`) uses a container hostname the function cannot
resolve in that mode. Fix: the function reads an optional, local-only `PADEL_DB_URL` first; `setup-db.ps1`
creates the git-ignored `supabase/functions/.env` from `.env.example` (`host.docker.internal:54322`) and restarts
the stack once (data kept). Hosted projects never set it.
**Verified on your PC (22:32 run): edge smoke 11/11 PASS under plain `supabase start`, first attempt, no fallback.**

**Issue 2 — test bug, fixed and verified.** In the same run, one database check failed:
"outsider sees only the public tournament" got `Edge smoke …, Public Americano`. The RLS behaved correctly: the
"Edge smoke" tournaments left by `edge-smoke.ts` are public, so an outsider must see them. The check wrongly
assumed an otherwise empty database (three other visibility checks had the same flaw). All four now count only
their own fixture rows. Proof in the build environment, on a database deliberately polluted with another owner's
public tournament (players, confirmed result, rest, contacts, generation log): old checks file → the same FAIL
as on your PC; new file → 35/35 PASS; clean database → 35/35 PASS.
**Verified on your PC (22:35): `bun scripts/db-checks.ts` → ALL DATABASE CHECKS PASSED (35 checks)**, on the
local database that holds the smoke-test tournaments.

**Milestone status: complete.** On your real local Supabase: migrations 1–3, 35/35 database checks,
46/46 integration tests, 61/61 engine tests, edge function under Deno 11/11.
