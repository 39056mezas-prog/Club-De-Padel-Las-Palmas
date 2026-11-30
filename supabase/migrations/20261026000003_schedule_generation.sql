-- Migration 3: round and match generation through the backend.
--
-- Why a schema change is needed:
--   * Duplicate-request protection: a generation request must be recorded with a unique key in the same
--     transaction that creates the rounds, so a retried or double-submitted request returns the original
--     result instead of creating a second schedule. Nothing in migrations 1-2 can hold that safely
--     (audit_log has no unique constraint).
--   * Traceability: every generated round points to the request that created it (who, when, which
--     engine version, which inputs), so a schedule can always be explained and reproduced.
--   * Round labels: round robin with fewer courts than matches splits a round into time slots
--     ("Round 2 - slot 1/2"); the label is stored rather than recomputed by every client.
-- Additive only: no existing column, constraint or policy changes.

create table public.schedule_generations (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  idempotency_key text not null unique check (length(idempotency_key) between 8 and 200),
  mode text not null check (mode in ('append', 'regenerate_unplayed')),
  request jsonb not null,
  response jsonb,
  engine_version text not null,
  removed_rounds int not null default 0 check (removed_rounds >= 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create index schedule_generations_tournament on schedule_generations (tournament_id, created_at desc);

alter table rounds
  add column generation_id uuid references schedule_generations(id) on delete set null,
  add column label text;

alter table schedule_generations enable row level security;
-- Staff can see the generation history; nobody writes it through the API (backend only).
create policy generations_read on schedule_generations for select using (is_staff(tournament_id));

-- Generation history is part of the audit trail: append-only, except that the backend fills `response`
-- once, in the same transaction that created the row.
create function public.schedule_generations_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'schedule_generations is append-only';
  end if;
  if old.response is not null
     or new.id <> old.id or new.tournament_id <> old.tournament_id or new.idempotency_key <> old.idempotency_key
     or new.request <> old.request or new.mode <> old.mode or new.created_by <> old.created_by then
    raise exception 'schedule_generations is append-only';
  end if;
  return new;
end $$;
create trigger schedule_generations_append_only before update or delete on schedule_generations
  for each row execute function schedule_generations_guard();
