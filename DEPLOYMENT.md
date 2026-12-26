# Railway deployment: Step 1 - local preparation

This step prepares the repository only. No Railway services or Neon databases
are created here. Cloud setup will be covered after this step is reviewed.

## What this step prepares

The production web process serves the built React frontend, the Express API
and native WebSockets from one hostname. The frontend can keep its existing
relative `/api` URLs and same-origin `/ws` connection.

The simulator remains a separate process. Both processes will eventually use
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

## Deployment settings prepared for later

These are reference values for the later deployment step, not actions to take now.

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
loader reads only the LLM settings. No credential values are needed for this
preparation step.

## Completion and limits

The repository changes for this step are prepared. Tests, typechecks, builds
and Docker image validation have not been run for these changes, as requested.
This is not a verified production deployment.

Before a production launch, verify frontend and asset serving, the unchanged
API contract, WebSocket replay and delivery latency with PostgreSQL and Redis.
The existing health endpoint only checks the HTTP process, not its dependencies.

Worker ownership during rolling deploys also remains to be addressed: one
configured replica can temporarily overlap its replacement. The existing
transaction lock protects sequence allocation but does not elect a single
simulator. This preparation does not claim uninterrupted production cadence.
