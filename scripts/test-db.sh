#!/usr/bin/env bash
# Applies all migrations to a throwaway local Postgres 16 and runs the asserting database checks.
# Exits non-zero if any check fails.
# Usage: PGBIN=/usr/lib/postgresql/16/bin ./scripts/test-db.sh
# Against local Supabase instead: `supabase db reset` then
#   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/tests/10_invariants.sql
set -euo pipefail
PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}
DIR=$(mktemp -d)
PORT=${PORT:-5544}
cd "$(dirname "$0")/.."
"$PGBIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
"$PGBIN/pg_ctl" -D "$DIR/data" -o "-k $DIR -p $PORT -c listen_addresses=''" -l "$DIR/pg.log" start >/dev/null
trap '"$PGBIN/pg_ctl" -D "$DIR/data" stop >/dev/null; rm -rf "$DIR"' EXIT
psql -h "$DIR" -p "$PORT" -U postgres -qc "create database padel"
psql -h "$DIR" -p "$PORT" -U postgres -d padel -v ON_ERROR_STOP=1 -q \
  -f supabase/tests/00_supabase_stub.sql $(ls supabase/migrations/*.sql | sed 's/^/-f /')
echo "Migrations applied."
for f in supabase/tests/[1-9]*.sql; do
  echo "── $f"
  psql -h "$DIR" -p "$PORT" -U postgres -d padel -v ON_ERROR_STOP=1 -f "$f" 2>&1 | sed -n 's/^psql:[^:]*:[0-9]*: NOTICE:  //p; /FAIL\|ERROR\|ALL /p'
  test "${PIPESTATUS[0]}" -eq 0
done

# The las_palmas package lives in a database of its own. Plain Postgres has no pg_cron, so it is stubbed.
echo "── supabase/las-palmas"
psql -h "$DIR" -p "$PORT" -U postgres -qc "create database palmas"
{ echo "create schema extensions; create schema cron; create function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';"
  cat supabase/las-palmas/0*.sql | sed '/^create extension if not exists pg_cron/d'
  cat supabase/tests/las-palmas.sql
} | psql -h "$DIR" -p "$PORT" -U postgres -d palmas -v ON_ERROR_STOP=1 -q 2>&1 | sed -n '/FAIL\|ERROR\|ALL /p'
test "${PIPESTATUS[1]}" -eq 0
