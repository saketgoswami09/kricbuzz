# Krikbuzz Live

Workspace scaffold for a real-time cricket match centre.

| Workspace | Intended stack |
| --- | --- |
| `apps/server` | Node.js, TypeScript, Express, native `ws`, PostgreSQL with Drizzle, Redis, Vitest, Supertest |
| `apps/web` | React, Vite, Tailwind CSS, Vitest |

## Commands

Use npm from the repository root:

- `npm ci` — install the locked dependencies.
- `npm test` — run both workspaces' tests.
- `npm run typecheck` — typecheck both workspaces.
- `npm run dev` — start the web development server.
- `npm run dev:server` — start the backend and restart it on source changes.
- `npm run simulate` — start the demo match simulator runner.
- `npm run db:reset-demo` — reset the local demo match after starting PostgreSQL.

## Server setup

Start PostgreSQL and Redis with `docker compose up -d --wait postgres redis`,
then apply the migrations with `npm run db:migrate --workspace @krikbuzz/server`.
From `apps/server`, run `npm run dev` for automatic restarts or `npm start` for a single run.
It listens on port `3000` by default; set `PORT` to override it.
Set `KRIKBUZZ_DATABASE_URL` to use another PostgreSQL database; the default is
`postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz`.

Set `KRIKBUZZ_REDIS_URL` on each server and the standalone simulator to use
another Redis service. The default is `redis://127.0.0.1:63791`. Compose
binds both services to loopback. Use the same PostgreSQL database and Redis
service across instances. Run one continuous simulator for the demo match.

## Authentication and roles

Apply the migrations above, including `0002_auth`, before accepting signups.
PostgreSQL stores users and sessions. No signing secret or admin environment
variable is needed. Use HTTPS outside local development and keep credentials,
request bodies and Authorization headers out of logs.

- `POST /api/auth/signup` accepts JSON `{email,password,name}` and returns 201.
  Emails are trimmed and lowercased. Use an ASCII email with a dotted domain,
  a nonblank name of up to 100 characters and a nonblank password of 8–256
  characters. Passwords retain whitespace and are hashed with salted scrypt.
  All new accounts are fans. The server ignores any supplied role.
- `POST /api/auth/login` accepts JSON `{email,password}` and returns 200.
  Both endpoints return `{"token":"...","user":{"id":"...","email":"...","name":"...","role":"fan"}}`
  with the account's current role. Invalid fields return 400, duplicate signup
  returns 409 and invalid credentials return 401.
- Send `Authorization: Bearer <token>` on protected requests. Each login issues
  a random token valid for 24 hours. Only the SHA-256 digest is stored.
  Expired sessions are rejected. Operators can periodically remove old rows
  with `DELETE FROM sessions WHERE expires_at <= now();`.

### Provision an admin

Create a dedicated account through signup and record the returned user ID.
Verify the account holder independently before granting privileges. Signup
does not verify email ownership. In a trusted PostgreSQL session connected to
the server database, replace both example values with the verified account's
UUID and normalized email, then run this statement.

```sql
WITH promoted AS (
  UPDATE users SET role = 'admin'
  WHERE id = '00000000-0000-0000-0000-000000000000'
    AND email = 'operator@example.org'
  RETURNING id, email, role
), revoked AS (
  DELETE FROM sessions USING promoted WHERE sessions.user_id = promoted.id
)
SELECT * FROM promoted;
```

Check that exactly one row was returned. The statement revokes prior sessions
for that account. Log in again to get a fresh token. To remove admin access,
repeat with `SET role = 'fan'`. The server reads the role on each request.

`POST /api/matches/:id/simulate` takes no body. An admin request commits one
ball and returns `{seq,ball}` using the same match row lock as the standalone
runner. Keep `npm run simulate` running for continuous demo play. Missing or
invalid credentials return 401, fans receive 403 and an admin requesting an
unknown match receives 404.

## Public API and live balls

- `GET /api/health` returns `{"status":"ok"}` without accessing the database.
- `GET /api/matches` returns an array of match rows, each with a `score` computed
  from its current innings' stored balls using `computeScore`. Repeated simulator
  innings are kept separate. No scoreboard is persisted.
- `GET /api/matches/:id/balls?since=0` returns `{"balls":[...]}` ordered by `seq`,
  containing every ball strictly after the cursor. Omitting `since` defaults to
  `0`; invalid cursors return HTTP 400. Empty or unknown matches return an empty
  balls array.

Start the simulator in a separate terminal with `npm run simulate` using the
same PostgreSQL database. Connect to `ws://localhost:3000/ws?matchId=demo&since=0`
on the HTTP server's port. Each frame is a stored ball row with an additional
`"type":"ball"` field. To resume, pass the last received `seq` as `since`.

Both parameters are required exactly once. Unknown matches and invalid cursors
close with code `1008`. Database failures close with code `1011`.

### Redis delivery and recovery

The simulator and admin route publish `{matchId,seq}` on `krikbuzz:balls`
only after the PostgreSQL transaction commits. Each HTTP server has one
dedicated subscriber and a separate publisher. A notification prompts the
hub to fetch committed rows from PostgreSQL. Local fans following the same
match at the same cursor share a live read.

On connection the hub registers the fan before reading pages of up to 256
rows strictly after `since`. Each socket has one read in flight at most.
Notifications during a read record the highest sequence seen. The hub reads
again if that sequence is still ahead after delivery. It advances only through
consecutive rows and ignores old or duplicate notifications.

Redis pub/sub has no replay log. A failed publish leaves the committed tick
successful. After resubscribing, the server checks PostgreSQL for missed
balls. It also checks the latest sequence of all locally followed matches in
one batched query every 400 ms, even while Redis is offline. This recovers
a missed final notification without waiting for another ball. Only fans
behind the database need a catch-up read. A socket with buffered writes
resumes on a later check after draining. PostgreSQL availability, query
latency and network backpressure affect delivery time.

### Integration tests

Start the local services and apply the migrations as above. Run the HTTP,
simulator and WebSocket tests with
`npm test --workspace @krikbuzz/server -- test/app.test.ts test/auth.test.ts test/simulatorRunner.test.ts test/ballHub.test.ts`.
Database tests use `TEST_DATABASE_URL`, defaulting to the same local PostgreSQL
database. For a separate test database, set `KRIKBUZZ_DATABASE_URL` to the
test URL when running the migration command. WebSocket tests use
`TEST_REDIS_URL` (default `redis://127.0.0.1:63791`), a unique channel and
unique match IDs. They use two loopback HTTP servers, disconnect only their
own subscriber and leave other Redis data untouched.
See `AGENTS.md` for the full contract and match invariants.
