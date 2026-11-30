# Architecture & Plan

## 1. Architecture

```
React + TS + Vite + Tailwind (organizer app, courtside scoring, public pages)
        │  supabase-js (reads via RLS, realtime subscriptions)
        ▼
Supabase Edge Function `tournament-ops` (Deno) ── src/server + src/engine (pure TS)
   rounds/preview|generate · results/submit|confirm|reject|void · substitutions · knockout · config
        │  one DB transaction per call (SUPABASE_DB_URL); every call re-checks permissions
        ▼
PostgreSQL (source of truth): constraints, RLS, transactional RPCs, append-only audit log
```

**Why:** the engine is pure and deterministic, so it is unit-testable without UI/DB, and the *same code*
runs in the browser (instant previews) and in the edge function (official results). Browsers can read
public data through RLS but have **no write access to official tables** (matches, participants on court,
results, standings, substitutions, rounds). Every official change goes through the backend service, which in a
single transaction: locks the tournament row (serializing all changes per tournament), checks permissions,
validates with the engine, writes, advances the bracket, recomputes standings and writes the audit log.
(The earlier `confirm_match_result` RPC was removed in migration 2: it accepted unvalidated scores.)

Formats are modules implementing a common contract: `validate(config, participants)`, `generateRound(...)`,
`rankingDefaults`, `knockoutOptions`. Adding King of the Court or Team Americano = a new module, no schema change.

## 2. Data model (implemented in `supabase/migrations`)

- `profiles` (auth users) · `players` (reusable, owned by organizer) · `player_contacts` (private, owner-only) · `clubs`
- `tournaments` (format, status, visibility, `config jsonb` + `config_version`) · `tournament_config_versions` · `tournament_templates` · `tournament_staff` (owner/admin/assistant)
- `tournament_participants` (player in a tournament: registered / waitlisted / checked_in / withdrawn / substitute)
- `teams` + `team_members` (fixed-team formats only; composite FKs keep members in the same tournament; one active team per participant)
- `stages` (qualifying / group / knockout / consolation) → `rounds` (seed + engine version stored) → `matches` (court, status, `version`)
- `match_sides` (A/B, optional `team_id`) + **`match_participants`** (who played which side, and `credited_participant_id`) — this is what supports dynamic partnerships. `unique(round_id, participant_id)` makes double-booking impossible.
- `bracket_links` (knockout wiring: side A of the final = winner of SF1)
- `match_results` (append-only revisions; exactly one `confirmed` per match; unique `idempotency_key`)
- `standings_snapshots` (rows + config version + engine version → rankings are always explainable later)
- `substitutions` (out, in, method, credit policy, round window, reason, who/when) · `invitations` (hashed tokens) · `audit_log` (append-only, trigger-protected)

## 3. Americano rotations, scoring, rankings, substitutions

**Rotation.** Per round: (1) choose resters — most games played rests first, fewest rests next, never twice in a row if avoidable; (2) local search over arrangements minimizing a cost of squared partner repeats (heavy), opponent repeats (lighter), optional skill imbalance; (3) because greedy round-by-round can corner itself, several full candidate schedules are built from deterministic sub-seeds and the best is kept. `forbid` repeats is a hard constraint with a feasibility pre-check (a player has n−1 possible partners) and an explanation + suggested round count when impossible. Locked/played rounds are never touched on regeneration.

**Scoring.** Each mode validates its own scores (24-point Americano must sum to 24; sets validate 6-4/7-5/7-6 and super tie-break to 10 win-by-2; no extra sets). A confirmed match expands to one entry per player: points for/against, W/D/L.

**Rankings.** "Points scored" (from courts) and "ranking points" (W/D/L table) are separate metrics. Organizer picks a primary metric and an ordered tie-break chain. Ties are resolved by recursive regrouping, so head-to-head is a mini-league among only the tied players. Unresolved ties are flagged; if one straddles the qualification cutoff, the knockout is blocked until the organizer resolves it. Optional rest compensation (average points for rested rounds).

**Substitutions.** Applied only to unplayed matches in the chosen round window. Completed/in-progress matches in the window → refused with "start from round N+1". Substitute double-booked → refused. Credit policy decides attribution via `credited_participant_id`: keep with original, transfer to substitute, or credit original (temporary sub). Automatic replacement = next eligible from ranking or waitlist. Every substitution is audited.

## 4. Fixed-team tournaments on the same system

The ranking/bracket code works on *competitors*. In team formats a competitor is a team (`Side = [teamId]`); `match_participants` still stores the two real players, and `match_sides.team_id` links the team. Snake-seeded groups → circle-method round robin → group qualifiers cross-seeded (A1–D2, D1–A2…) into a standard bracket (byes to top seeds, optional third place). Winners auto-advance; a correction is refused if a later match already has a result.

## 5. Phased plan

1. ✅ Requirements, architecture, schema.
2. ✅ (engine-first) Engine: Americano, Mexicano, round robin, rankings, knockout, substitutions + tests. ✅ Migration + RLS + result RPC, DB-tested.
3. Edge functions wrapping the engine + Zod config schemas; integration tests against a local Supabase.
4. React app shell, auth, players (CSV import, duplicates), tournament wizard with presets & templates.
5. Schedule/court view with preview → commit, courtside scoring (phone-first), live leaderboard (Realtime).
6. Substitution UI with impact preview, knockout builder + bracket view, score corrections & audit view.
7. Public spectator pages, accessibility pass, Playwright end-to-end runs of the sample tournaments, deployment docs.

## 6. Risks & edge cases

- Late-schedule cornering in rotations (mitigated: multi-attempt search; measured results in README).
- Ties at the qualification line (blocked, organizer decides).
- Corrections after dependent matches (blocked in engine *and* DB).
- Concurrent scorers on one match (row lock + version check + idempotency key).
- Uneven participation with odd counts (rest fairness; optional average-points or win% / avg-points ranking).
- Config changes mid-tournament (versioned config; only rounds not yet played are regenerated; snapshots store config version).
- Mexicano with substitutes/late joiners (placed at bottom of ranking for grouping).
- Privacy: contacts in a separate owner-only table; public view exposes name/avatar/club only.

## 7. Defaults assumed

Americano: 24-point matches, rank by total points → wins → point diff → head-to-head; partners minimized.
Mexicano: 1+4 vs 2+3 split, random first round. Fixed teams: 3/1/0 table, H2H → sets diff → games diff.
Substitutions: manual + waitlist allowed, keep points with original. Knockout from individuals: balanced pairs (1+8, 2+7…), points reset. Times stored in UTC, shown in venue time zone.

## 8. Backend operations (implemented, integration-tested)

| Operation | Who | Guarantees |
|---|---|---|
| `results/submit` | staff: enter + confirm · player: submit for review (if `allow_player_score_submission`) | engine validation (incl. no knockout draws); idempotency key (replay returns the same answer, reuse with other data → 409); `expectedVersion` (stale → 409); concurrent submissions → exactly one wins |
| correction (submit on a confirmed match) | owner/admin, reason required | old revision kept as `superseded`; refused if a later bracket match already has a result; allowed after completion |
| `results/confirm` · `results/reject` | staff | submissions re-validated under current rules; two sides disagreeing → match `disputed` until staff decides |
| `results/void` | owner/admin, reason | standings and bracket roll back |
| `substitutions` | owner/admin | only unplayed matches change; played matches → refused with the round to start from; credit policy; waitlist/ranking auto-pick; team membership follows; warns when top-N qualification changes |
| `knockout` | owner/admin | entrants must be active players; byes resolved; winners (and SF losers to 3rd place) advance on confirmation |
| `config` | owner/admin | running tournament: impacts listed, applied only when acknowledged; versioned; standings recomputed with new rules, old snapshots kept |
| `rounds/preview` | staff | exactly what `rounds/generate` would write; writes nothing |
| `rounds/generate` | owner/admin | engine-generated rounds, matches, courts, rests; idempotency key + `expectedRoundCount`; one transaction; audited; `mode: regenerate_unplayed` rebuilds only rounds that have not started |

Official standings are recomputed **only** from confirmed results, inside the confirming transaction, and stored
with rules version, engine version and results version. A rest counts only once its round is finished.

## 9. Decisions from the review (your answers)

- **Rest compensation**: `none` (default) · `average_points` · `fixed_points`. Matches played and rests are always in
  the standings rows. Ranking by a cumulative metric (total points, wins, …) while matches played differ raises
  `rankings.unequal_participation` with a suggestion (average points, win %, or compensation).
- **Knockout pairs** (per tournament): `balanced` (1+8, 2+7…), `top_with_top` (1+2, 3+4…), `manual` (validated: every
  qualifier exactly once, nobody else). *Top N players form N/2 pairs*: semifinals need 8 qualified players.
  - Odd qualifier count: refused at configuration time and at build time with the two nearest valid counts; if a
    withdrawal makes it odd, replace the player with the next eligible one (`automatic_ranking`).
  - Non-power-of-two pair counts: top pairs get byes (e.g. 6 players → 3 pairs → top pair straight to the final).
  - Ties at the cutoff: never auto-resolved. The organizer picks `manual` (choose from the tied group),
    `random_draw` (seeded, reproducible, seed kept in the audit log) or `decider` (play-off match).
- **Score entry**: staff-entered = confirmed (default). Player submission is a per-tournament switch; standings never
  change on a submission, only on confirmation.
- **Languages**: `tournaments.language` (public pages, notifications for that event) and `profiles.preferred_language`
  (the signed-in user's UI) are separate columns, `en`/`es`. Engine and backend return stable `code`s for every
  issue/error, so the UI translates from a message catalog rather than from English strings.

## 10. Fixed-team structures

`planFixedTeam` takes exactly one structure — `single_elimination`, `round_robin` (optionally double) or
`groups_knockout` — each with its own validation; nothing forces a tournament through groups. Group stages split
courts between simultaneous groups, and `knockoutFromGroups` refuses to build while a group's cutoff is tied.

## 11. Not yet implemented

Registration operations (check-in, waitlist management, CSV import), consolation brackets, King of the Court /
Team Americano, time scheduling (match duration, rest periods), notifications, UI and the en/es message catalog.

## 12. Round generation (migration 3, `src/server/rounds.ts`)

One planning function, shared by preview and generate, loads the tournament, eligible players
(`registered`/`checked_in`/`substitute`, or only `checked_in` when `schedule.requireCheckIn`), active courts and
existing rounds, then calls the engine. Nothing is scheduled by the client.

| Format | What one generate call does |
|---|---|
| Americano | all remaining rounds up to `schedule.rounds` (or `count` of them); existing rounds are locked history for rest fairness and repeat avoidance |
| Mexicano | the next round only, from the official standings; refused until the previous round is finished |
| Fixed teams | the whole structure from `schedule.fixedTeam`: single elimination (bracket), round robin (time slots when courts are short), or groups (one stage per group, `teams.group_label` set) |

Generate locks the tournament row, replays a known idempotency key, refuses a stale `expectedRoundCount`, writes
rounds/matches/sides/participants/byes plus a `schedule_generations` row (request, response, engine version) and
an audit entry, all in one transaction. The database still enforces one player per round, one match per court
per round, and on-court/off-court exclusivity, so even an engine bug cannot store a conflicting schedule.

`regenerate_unplayed` deletes only trailing rounds with no started match and no result of any kind, then
regenerates them from the current roster (e.g. after a withdrawal). Fixed-team schedules can be rebuilt only
before any match starts.

Migration 3 (additive): `schedule_generations` (append-only, staff-readable, backend-written) and
`rounds.generation_id` / `rounds.label`.
