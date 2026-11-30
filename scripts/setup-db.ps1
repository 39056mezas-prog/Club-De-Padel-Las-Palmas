# Local database setup for the padel project (Windows PowerShell 5.1+ or PowerShell 7).
# Run from anywhere:
#   powershell -ExecutionPolicy Bypass -File <project>\scripts\setup-db.ps1          # start + verify
#   powershell -ExecutionPolicy Bypass -File <project>\scripts\setup-db.ps1 -Fresh   # wipe local DB first
#
# -Fresh stops the local stack and deletes its LOCAL data volume (never a cloud project), then starts it
# again so every migration is applied to an empty database. Use it after a failed reset or a schema change.
#
# What it does (local only, never touches a cloud project):
#   1. checks git / node / bun / docker / supabase CLI; offers to install bun and the Supabase CLI
#   2. starts Docker Desktop if it is installed but not running
#   3. supabase init (only if supabase/config.toml is missing), supabase start (applies the migrations)
#   4. applies new migrations without a reset (supabase migration up), runs the database checks,
#      the backend integration tests, the engine tests and the edge function smoke test (Deno)
# Everything is written to setup-db.log in the project folder.

param([switch]$Fresh)

$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $PSScriptRoot
$Log = Join-Path $Root 'setup-db.log'
Set-Location $Root
Set-Content -Path $Log -Value "padel setup-db $(Get-Date -Format o)" -Encoding UTF8
$results = [ordered]@{}

function Log([string]$line) {
  Write-Host $line
  Add-Content -Path $Log -Value $line -Encoding UTF8
}

function Step([string]$name, [scriptblock]$cmd) {
  Log ""
  Log "=== $name"
  $global:LASTEXITCODE = 0
  & $cmd 2>&1 | ForEach-Object { Log ("$_") }
  $code = $LASTEXITCODE
  Log "=== $name -> exit $code"
  $results[$name] = if ($code -eq 0) { 'PASS' } else { "FAIL (exit $code)" }
  return $code
}

function Have([string]$exe) { [bool](Get-Command $exe -ErrorAction SilentlyContinue) }

function Ask([string]$q) {
  $a = Read-Host "$q [y/N]"
  return $a -match '^(y|yes|s|si)$'
}

Log "Project: $Root"
Log "PowerShell: $($PSVersionTable.PSVersion)"

# ---------- 1. tools ----------
Log ""
Log "=== Tools"
foreach ($t in 'git', 'node', 'bun', 'docker', 'supabase', 'scoop') {
  if (Have $t) {
    $v = (& $t --version 2>&1 | Select-Object -First 1)
    Log ("  {0,-9} {1}" -f $t, $v)
  } else {
    Log ("  {0,-9} MISSING" -f $t)
  }
}

if (-not (Have 'bun')) {
  if (Ask 'Bun is missing. Install it now with the official installer (bun.sh)?') {
    powershell -NoProfile -ExecutionPolicy Bypass -Command "irm bun.sh/install.ps1 | iex" 2>&1 | ForEach-Object { Log ("$_") }
    $env:Path = "$env:USERPROFILE\.bun\bin;$env:Path"
  }
}
if (-not (Have 'supabase')) {
  if ((Have 'scoop') -and (Ask 'The Supabase CLI is missing. Install it now with Scoop?')) {
    scoop bucket add supabase https://github.com/supabase/scoop-bucket.git 2>&1 | ForEach-Object { Log ("$_") }
    scoop install supabase 2>&1 | ForEach-Object { Log ("$_") }
  }
}
$missing = @('bun', 'docker', 'supabase') | Where-Object { -not (Have $_) }
if ($missing.Count -gt 0) {
  Log ""
  Log "STOPPED: missing required tools: $($missing -join ', ')"
  if ($missing -contains 'docker') { Log "  Install Docker Desktop: https://www.docker.com/products/docker-desktop/ (restart may be required), then run this script again." }
  if ($missing -contains 'supabase') { Log "  Install the Supabase CLI: scoop bucket add supabase https://github.com/supabase/scoop-bucket.git; scoop install supabase" }
  if ($missing -contains 'bun') { Log "  Install Bun: powershell -c `"irm bun.sh/install.ps1 | iex`"" }
  exit 1
}

# ---------- 2. Docker running? ----------
docker info *> $null
if ($LASTEXITCODE -ne 0) {
  $dd = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
  if (Test-Path $dd) {
    Log "Docker is installed but not running: starting Docker Desktop (up to 3 minutes)..."
    Start-Process $dd
    for ($i = 0; $i -lt 36; $i++) {
      Start-Sleep -Seconds 5
      docker info *> $null
      if ($LASTEXITCODE -eq 0) { break }
    }
  }
  docker info *> $null
  if ($LASTEXITCODE -ne 0) {
    Log "STOPPED: Docker is not running. Open Docker Desktop, wait until it says 'Engine running', then run this script again."
    exit 1
  }
}
Log "Docker engine: running"

# ---------- 3. Supabase local stack ----------
Step 'Copy shared code into the edge function' { bun scripts/sync-functions.ts } | Out-Null

if (-not (Test-Path (Join-Path $Root 'supabase\config.toml'))) {
  if ((Step 'supabase init' { supabase init --yes }) -ne 0) { Log 'STOPPED at supabase init'; exit 1 }
} else {
  Log ""
  Log "=== supabase init: skipped (supabase/config.toml already exists)"
}

# Local-only database address for the edge runtime (see supabase/functions/.env.example).
$fnEnv = Join-Path $Root 'supabase\functions\.env'
$restartForEnv = $false
if (-not (Test-Path $fnEnv)) {
  Copy-Item (Join-Path $Root 'supabase\functions\.env.example') $fnEnv
  Log ""
  Log "Created supabase/functions/.env (local database address for the edge function)."
  $restartForEnv = $true
}

if ($restartForEnv -and -not $Fresh) {
  # The edge runtime reads supabase/functions/.env when the stack starts; a plain stop keeps all data.
  Step 'supabase stop (restart so the edge runtime loads supabase/functions/.env; data kept)' { supabase stop } | Out-Null
}

if ($Fresh) {
  if ((Step 'supabase stop --no-backup (wipes the LOCAL database only)' { supabase stop --no-backup }) -ne 0) {
    Log 'STOPPED at supabase stop.'
    exit 1
  }
}

# `supabase start` applies every migration in supabase/migrations to a new local database.
if ((Step 'supabase start (first run downloads images: several minutes)' { supabase start --yes }) -ne 0) {
  Log 'STOPPED at supabase start. Common causes: Docker not fully started, or ports 54321-54324 in use.'
  exit 1
}

# Apply migrations added since the stack was created (keeps existing data; no reset).
if ((Step 'supabase migration up (apply new migrations, keep data)' { supabase migration up --local --yes }) -ne 0) {
  Log 'STOPPED at supabase migration up: a new migration failed (see the error above). Nothing else was changed.'
  exit 1
}
Step 'Migrations applied to the local database' { supabase migration list --local } | Out-Null

# ---------- 4. checks and tests ----------
$dbUrl = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
Step 'Database checks against local Supabase' { bun scripts/db-checks.ts $dbUrl } | Out-Null
$env:PADEL_TEST_DB_URL = $dbUrl
Step 'Backend integration tests (bun test)' { bun test } | Out-Null
# Engine tests run under Bun too (Node would need version 22.18+ for TypeScript).
$engineTests = Get-ChildItem -Path (Join-Path $Root 'tests') -Filter '*.test.ts' | ForEach-Object { './tests/' + $_.Name }
Step 'Engine tests (bun)' { bun test @engineTests } | Out-Null

# Edge function under Deno, through the local API gateway, with real Auth users.
$smoke = Step 'Edge function smoke test (Deno, real gateway and Auth)' { bun scripts/edge-smoke.ts }
if ($smoke -ne 0) {
  Log 'Retrying with `supabase functions serve tournament-ops` running in the background...'
  $serveLog = Join-Path $Root 'functions-serve.log'
  $serve = Start-Process -FilePath 'supabase' -ArgumentList 'functions', 'serve', 'tournament-ops' -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput $serveLog -RedirectStandardError "$serveLog.err"
  Start-Sleep -Seconds 20
  Step 'Edge function smoke test (retry with functions serve)' { bun scripts/edge-smoke.ts } | Out-Null
  Stop-Process -Id $serve.Id -Force -ErrorAction SilentlyContinue
  Log "functions serve output: $serveLog"
}

# ---------- summary (no keys printed) ----------
Log ""
Log "=== Local endpoints"
$status = supabase status -o json 2>$null | Out-String
try {
  $s = $status | ConvertFrom-Json
  Log "  API URL:    $($s.API_URL)"
  Log "  Studio:     $($s.STUDIO_URL)"
  Log "  Database:   postgresql://postgres:postgres@127.0.0.1:54322/postgres"
} catch { Log "  (run 'supabase status' to see URLs and keys)" }

Log ""
Log "=== SUMMARY"
foreach ($k in $results.Keys) { Log ("  {0,-60} {1}" -f $k, $results[$k]) }
Log ""
Log "Log saved to $Log"
