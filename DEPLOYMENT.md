# Railway deployment

Live URL: https://web-production-04e8c751.up.railway.app

Railway project: `krikbuzz-live` (`ea388695-2ed4-4a23-8da4-065c42aac666`).
Environment: `production`. The web, simulator and Redis services each have one
replica in Singapore (`asia-southeast1-eqsg3a`). PostgreSQL is the separate
Neon project documented in [NEON_SETUP.md](NEON_SETUP.md).

Deployment uses local CLI uploads, not GitHub automatic deployments. Both app
services build the repository root Dockerfile. Future source changes need an
explicit deployment to each affected service.

| Service | Start command | Settings |
| --- | --- | --- |
| `web` | `npm start` | Pre-deploy `npm run db:migrate`; healthcheck `/api/health`; restart always |
| `simulator` | `npm run simulate` | Continuous duration `0`; restart always; overlap `0`, draining `1` second |
| `Redis` | Railway Redis template | Private networking and persistent `/data` volume |

The public web domain targets port `8080`, which Railway supplies as `PORT`.
Do not expose the simulator or Redis publicly.

## Private service variables

Both app services have `NODE_ENV=production`, pooled `KRIKBUZZ_DATABASE_URL`
and `KRIKBUZZ_REDIS_URL` referencing `${{Redis.REDIS_URL}}`. Only web needs
`KRIKBUZZ_DATABASE_URL_UNPOOLED` for its migration step. The simulator has
`SIMULATOR_DURATION_MS=0`. Credential values were transferred privately to
Railway; they are not stored in this document or committed files.

Web uses `LLM_PROVIDER=groq`, a private `LLM_API_KEY` and
`LLM_MODEL=openai/gpt-oss-120b` for moderation and Ask. The simulator references
web's provider and key through Railway and sets `LLM_MODEL=qwen/qwen3.8-27b`
separately. This keeps continuous commentary off the web model's request quota.
Check Groq usage before evaluation. If Groq is unavailable, chat uses the local
word list, which can miss harassment that the model would block.

The simulator logs the ball sequence when a fresh provider choice passes
validation. It reuses validated wording choices for equivalent outcomes and
limits requests to 80 per 24 hours per process. A restart resets this local
budget. Groq's own rate limits continue across restarts.

## What this step prepares

The production web process serves the built React frontend, the Express API
and native WebSockets from one hostname. The frontend can keep its existing
relative `/api` URLs and same-origin `/ws` connection.

The simulator remains a separate process. Both processes use
the same PostgreSQL database and Redis service.

## Local changes

1. Pin Node.js to `26.13.1` in `package.json`, `.node-version` and the Dockerfile.
   This matches the Node version installed in this workspace.
2. Add these npm commands at the repository root:

   | Command | Purpose |
   | --- | --- |
   | `npm run build` | Build the frontend into `apps/web/dist` |
   | `npm start` | Start Express and the WebSocket server |
   | `npm run db:migrate` | Apply the existing Drizzle migrations |
   | `npm run simulate` | Run the existing continuous simulator |

3. In production, serve `apps/web/dist` through Express. Resolve its location
   relative to the server source, so startup does not depend on the working
   directory. Fail at startup if the frontend build is missing. Keep `/api`
   and `/ws` out of static-file handling. Local Vite development stays the same.
4. Add a Dockerfile that installs locked npm dependencies, builds the frontend
   and starts the web process. The simulator can use the same image with its
   start command overridden to `npm run simulate`.
5. Add `.dockerignore` to keep local dependency directories, generated builds,
   Git metadata and private environment files out of the image build context.
6. Expand `.env.example` to document the database and Redis variable names.
   Do not replace the example values with production credentials in Git.

## Deployment settings

These settings are deployed for both application services.

| Setting | Web process | Simulator process |
| --- | --- | --- |
| Build context | Repository root | Repository root |
| Image definition | Root `Dockerfile` | Root `Dockerfile` |
| Start command | `npm start` (image default) | `npm run simulate` |
| HTTP health path | `/api/health` | None; monitor ball generation |
| Duration | Long-running | Long-running; `SIMULATOR_DURATION_MS` unset or `0` |

The Dockerfile sets `NODE_ENV=production`. Express listens on `0.0.0.0` using
the platform's `PORT`, with `3000` as the local fallback. Do not use the Vite
development server as the production web process.

Keep development dependencies in this image: the existing server, simulator
and migration commands need `tsx` and `drizzle-kit`. The backend currently
runs TypeScript directly; there is no compiled backend `dist` entry point.

Database and Redis settings must be real process/service variables. Copying
`.env.example` to `.env` alone does not configure them: the existing `.env`
loader reads only the LLM settings. The actual database and Redis values are
configured privately in Railway.

## Completion and limits

The frontend build, four migration configuration tests and both workspace
typechecks passed before deployment. Both Railway Docker builds and the web
pre-deploy migration step succeeded. The earlier disposable-database server
suite passed 204 tests; the earlier frontend run had 126 passes and 11 failures
in unchanged Ask panel tests. The full repository suite is not green.

Live verification on 2026-12-26 confirmed HTTP 200 for frontend, JavaScript,
CSS, health, match listing and demo balls. Three WebSocket clients each received
six consecutive new balls (sequences 15 through 20), with no gaps or duplicates.
Maximum persisted-row timestamp gap was 2752 ms; row timestamp to receipt was
181 to 197 ms across 18 live frames. Reconnect replay and HTTP replay agreed.
These are short sample observations using row timestamps, not an exact commit
latency measurement or a long-duration/load guarantee. The existing health
endpoint only checks the HTTP process, not its dependencies.

The worker is configured with one replica and zero deployment overlap. The
existing transaction lock protects sequence allocation but does not elect a
single simulator; do not add worker replicas. Restart and rollout cadence under
failure still require broader operational testing.
