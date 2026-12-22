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

The `src` and `test` directories are placeholders. No API, simulator, persistence, or UI features are implemented yet. See `AGENTS.md` for the contract and match invariants.
