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
- `npm run simulate` — start the demo match simulator runner.
- `npm run db:reset-demo` — reset the local demo match after starting PostgreSQL.

## Read-only API and live balls

Start the local PostgreSQL service with `docker compose up -d postgres`, then apply
the existing migrations with `npm run db:migrate --workspace @krikbuzz/server`.
Start the HTTP server with `npm start --workspace @krikbuzz/server`.
It listens on port `3000` by default; set `PORT` to override it.
Set `KRIKBUZZ_DATABASE_URL` to use another PostgreSQL database; the default is
`postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz`.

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

The single-server hub reads committed rows in ascending order, then checks for
new rows every 200 ms. Live fans at the same match and cursor share a query.
Both parameters are required exactly once. Unknown matches and invalid cursors
close with code `1008`. Database failures close with code `1011`.

Run the HTTP and WebSocket tests with
`npm test --workspace @krikbuzz/server -- test/app.test.ts test/ballHub.test.ts`.
Database tests use `TEST_DATABASE_URL`, defaulting to the same local PostgreSQL
database. Apply migrations to the test database before running them.
See `AGENTS.md` for the full contract and match invariants.
