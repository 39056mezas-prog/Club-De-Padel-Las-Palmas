// Runs supabase/tests/10_invariants.sql without psql (handy on Windows).
// Usage: bun scripts/db-checks.ts [connection-url]
// Default URL is the local Supabase database: postgresql://postgres:postgres@127.0.0.1:54322/postgres
// The checks run in one transaction and roll back: they never leave data behind.
import { SQL } from 'bun';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const url = process.argv[2] ?? process.env.PADEL_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const file = readFileSync(join(import.meta.dir, '..', 'supabase/tests/10_invariants.sql'), 'utf8');
const body = file.split('\n').filter((l) => !l.trimStart().startsWith('\\')).join('\n');
const checks = (body.match(/select pg_temp\.expect_(fail|value)\(/g) ?? []).length;
const db = new SQL(url, { max: 1 });
try {
  await db.unsafe(body);
  console.log(`ALL DATABASE CHECKS PASSED (${checks} checks)`);
} catch (e: any) {
  await db.unsafe('rollback').catch(() => {});
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
