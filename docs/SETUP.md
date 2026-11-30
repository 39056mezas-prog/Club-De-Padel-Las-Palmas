# Setup: Git, local Supabase, development and production

Commands are for **Windows PowerShell**. Your project currently lives one folder deeper than expected:
`C:\proyectopadel\padel\padel` (the ZIP contained a `padel` folder). That works fine. If you prefer
`C:\proyectopadel\padel` as the root, move the inner folder's contents up one level *before* `git init`.

Environments, in order: **local** (your PC, Docker) → **development** (a cloud Supabase project used only for
testing) → **production** (a separate cloud project, created later). Never point the local tools at production
until development has been verified.

## 1. Install the tools (once)

| Tool | Why | Install |
|---|---|---|
| Git | version control | https://git-scm.com/download/win |
| Node.js 22.18+ (or 24) | engine tests, later the web app | https://nodejs.org |
| Bun | integration tests, scripts | `powershell -c "irm bun.sh/install.ps1 \| iex"` |
| Docker Desktop | runs local Supabase | https://www.docker.com/products/docker-desktop/ (start it before `supabase start`) |
| Supabase CLI | migrations, local stack, deploys | you already have Scoop: `scoop bucket add supabase https://github.com/supabase/scoop-bucket.git` then `scoop install supabase` |

Check: `git --version`, `node -v`, `bun -v`, `docker version`, `supabase --version`.

## 2. Git (local repository + private GitHub repo)

```powershell
cd C:\proyectopadel\padel\padel
git init -b main
git add .
git status            # check: no .env files, no supabase/.temp, no node_modules
git commit -m "Engine, schema, trusted backend and tests"
```

Create a **private** repository on GitHub (e.g. `padel-tournaments`), then:

```powershell
git remote add origin https://github.com/<you>/padel-tournaments.git
git push -u origin main
```

`.gitignore` already excludes `.env*` (except `.env.example`), Supabase temp folders and the generated
`supabase/functions/_shared`. Never commit keys or the database password.

## 3. Local Supabase (your PC)

```powershell
cd C:\proyectopadel\padel\padel
supabase init          # creates supabase/config.toml; keeps the existing migrations. Answer "N" to the editor prompts.
supabase start         # first run downloads the Docker images (several minutes). Prints the local URLs and keys.
                       # supabase start applies supabase/migrations on first start
supabase migration up --local   # later: applies NEW migrations and keeps your data (never resets)
```

Verify the database rules against the real Supabase auth/roles (rolled back, leaves no data):

```powershell
bun scripts/db-checks.ts
# expected: ALL DATABASE CHECKS PASSED (35 checks)
```

Run every test suite:

```powershell
bun test ./tests/americano.test.ts ./tests/defects.test.ts ./tests/hardening.test.ts ./tests/scoring-rankings.test.ts ./tests/mexicano-subs-knockout.test.ts   # engine: 61 tests
$env:PADEL_TEST_DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"
bun test                                   # backend integration: 46 tests (creates and drops throwaway databases)
bun scripts/edge-smoke.ts                  # the edge function under Deno through the local gateway
```

The edge function needs one local-only setting: copy `supabase/functions/.env.example` to
`supabase/functions/.env` (the setup script does this) and restart with `supabase stop` + `supabase start`.
It points the function at the local database through `host.docker.internal`, because the address Supabase
injects under `supabase start` uses a container name the function can't resolve on Windows. The file is
git-ignored and must never be copied to a hosted project.

Run the backend function locally:

```powershell
bun scripts/sync-functions.ts              # copies src/engine + src/server into supabase/functions/_shared
supabase functions serve tournament-ops
```

Studio (table browser) is at http://127.0.0.1:54323. Stop everything with `supabase stop`.
Or run everything above in one go: `powershell -ExecutionPolicy Bypass -File scripts\setup-db.ps1`.

## 4. Development project (cloud, test data only)

1. In https://supabase.com/dashboard create a project named **padel-dev** (choose a strong database password and
   store it in a password manager).
2. Link and deploy:

```powershell
supabase login
supabase link --project-ref <padel-dev project ref>
supabase db push                           # applies the same migrations
bun scripts/sync-functions.ts
supabase functions deploy tournament-ops
```

3. Optional check against dev (rolled back): `bun scripts/db-checks.ts "<dev connection string from Dashboard → Connect>"`.
   **Do not run the checks or the integration tests against production.**

## 5. Production (later)

Create a separate project (**padel-prod**) only when dev has been verified end-to-end. Deploy the same commit:
`supabase link --project-ref <prod ref>`, `supabase db push`, `supabase functions deploy tournament-ops`.
Never run `supabase db reset` against a linked cloud project. Enable backups/PITR on the production plan.

## Keys: what goes where

| Secret | Where it may live | Never |
|---|---|---|
| anon (publishable) key + project URL | web app `.env.local` (`VITE_SUPABASE_*`) | — (public by design; RLS protects data) |
| service_role key | nowhere in this project (not needed) | frontend, Git |
| database password / connection string | your password manager; CLI prompts | frontend, Git |
| `SUPABASE_DB_URL` | injected automatically into edge functions by Supabase | — |

The edge function reaches the database with `SUPABASE_DB_URL` and checks permissions itself on every call
(tested). Browsers can read public data through RLS but cannot write official tournament data at all.
