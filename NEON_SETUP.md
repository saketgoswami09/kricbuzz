# Neon PostgreSQL for Krikbuzz Live

## Connection settings

Keep the existing `pg` driver and Drizzle ORM. Set actual process/service
variables; the app's root `.env` loader reads only LLM settings.

| Variable | Where | Value |
| --- | --- | --- |
| `KRIKBUZZ_DATABASE_URL` | Railway web and simulator services | Neon pooled connection string (`-pooler` in hostname) |
| `KRIKBUZZ_DATABASE_URL_UNPOOLED` | Migration job or service running migrations | Direct connection string for the same project, branch, database and role |

Preserve Neon's TLS connection parameters. Keep credentials in Railway's
service variables or a local secret environment, never Git, chat or command
arguments. Neon CLI's standard `DATABASE_URL` and `DATABASE_URL_UNPOOLED`
names are not read by this app. Map their values to the names above.

Drizzle prefers `KRIKBUZZ_DATABASE_URL_UNPOOLED`, falls back to the existing
`KRIKBUZZ_DATABASE_URL` for local/direct connections, and rejects a pooled
Neon URL. Runtime processes continue to use only `KRIKBUZZ_DATABASE_URL`.

## Account and project selection

From your own interactive PowerShell terminal, sign in:

```powershell
npm.cmd exec --yes --package=neon -- neon login
```

Complete browser authorization, then select a dedicated Krikbuzz project or
create a new one named `krikbuzz-live` in the Neon Console. Choose a region
close to the Railway backend. Do not reuse an unrelated application's project.
Record only the nonsecret project ID and branch/database names for review.
In the Console's Connect dialog, obtain pooled and direct connection strings
for the same target. Store them privately under the variable names above.
Avoid commands that print connection strings. No Neon API key is needed on
Railway for ordinary PostgreSQL access.

## Apply existing migrations

First inspect the target read-only. For an existing Krikbuzz database, check
Drizzle's migration history against `apps/server/drizzle/meta/_journal.json`.
Stop on conflicting schemas or untracked tables; do not reset, push a schema,
or mark migrations applied manually. Migration `0006` updates legacy demo
player names, so test pending migrations on an isolated branch before applying
them to an existing database with data.

With the direct URL set privately as `KRIKBUZZ_DATABASE_URL_UNPOOLED`, run:

```powershell
npm.cmd run db:migrate
```

Run migrations once before starting the web and simulator processes. The
existing eight migrations (`0000` through `0007`) create the schema and insert
`demo` with `status = 'live'` and `current_innings = 1` only if it is absent.
Do not run `db:reset-demo`: it deletes existing demo history.

Use read-only SQL to verify the migration count, match and sequence:

```sql
SELECT count(*) AS applied_migrations FROM drizzle.__drizzle_migrations;
SELECT id, status, current_innings, team1, team2 FROM matches WHERE id = 'demo';
SELECT count(*) AS balls, min(seq) AS first_seq, max(seq) AS last_seq,
       count(DISTINCT seq) AS unique_sequences
FROM balls WHERE match_id = 'demo';
```

Compare migration history hashes to the checked-in migration files as well as
the count. A new database may have zero balls until the simulator starts.
For populated demo history starting at 1, count, distinct count and maximum
sequence must agree.

## Railway runtime verification

Use the same pooled database URL and `KRIKBUZZ_REDIS_URL` on both services.
Web starts with `npm start`; a separate always-running worker starts with
`npm run simulate`. Keep `SIMULATOR_DURATION_MS` unset or `0`. PostgreSQL alone
does not generate balls. Keep one simulator replica configured, accounting
for temporary overlap during rolling deployments.

Verify `/api/health`, `/api/matches`, the demo balls endpoint and WebSocket
replay. Observe increasing demo sequences and ball generation intervals of at
most three seconds, and measure delivery within one second. The health route
alone does not verify the database, Redis or simulator. If cold starts or
resource limits prevent the cadence, adjust the deployment before launch.

Run the repository's tests only against a disposable local/test database and
Redis. Some tests delete fixtures or tables; never point `TEST_DATABASE_URL`
at this live Neon database.

## Setup status

Created a dedicated project on 2026-12-26:

| Setting | Value |
| --- | --- |
| Project | `krikbuzz-live` |
| Project ID | `bitter-mode-98462957` |
| Region | Singapore (`aws-ap-southeast-1`) |
| PostgreSQL | 16 |
| Branch | `main` |
| Database | `krikbuzz` |
| Role | `krikbuzz_owner` |

The workspace is linked through ignored `.neon`. Both private connection
URLs are in ignored `.env`, preserving the existing LLM settings. The prior
process-level `DATABASE_URL` is unrelated and is not used by this app.

All eight migrations were applied through the direct connection after
confirming the new database was empty. Their history hashes match the
repository. The pooled connection verified `demo` is live in innings 1,
Mumbai Mariners versus Delhi Falcons. Read-only Supertest checks for health,
match listing and demo balls passed through the pooled connection. Existing
projects were not changed.

From the repository root, explicitly load the private environment when starting
locally (Node's `--run` executes the existing scripts, which use npm):

```powershell
node --env-file=.env --run dev:server
# In another terminal, with Redis available:
node --env-file=.env --run simulate
# For future migrations:
node --env-file=.env --run db:migrate
```

Set `KRIKBUZZ_REDIS_URL` in each process/service to your Redis connection;
otherwise the app uses the local development Redis default. On Railway, copy
the private database values directly from `.env` into the corresponding service
variables. Use Singapore for the backend too if available. Do not put these
URLs in frontend variables or share them in chat. Railway web, simulator and
Redis are now deployed; see [DEPLOYMENT.md](DEPLOYMENT.md) for the live URL and
verification results. The separate simulator generates the demo balls.

Local verification applied all eight migrations to a fresh disposable database
and confirmed `demo` is live with the expected teams. Server tests and both
workspace typechecks passed. The frontend suite passed 126 tests and failed
11 in the unchanged Ask panel tests (`test/ask.test.tsx`, missing button
selector). This is not a fully green repository test run.
After connecting Neon, all four migration configuration tests and both
workspace typechecks passed again. The destructive integration suite was
never pointed at the new cloud database.
