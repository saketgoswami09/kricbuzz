import express from "express";
import type { ErrorRequestHandler } from "express";
import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { authRouter, requireAuth } from "./auth.js";
import type { PublishBall } from "./ballEvents.js";
import { createBallStore, parseSince } from "./ballStore.js";
import { computeScore } from "./computeScore.js";
import { balls, matches } from "./schema.js";
import { createSimulatorRunner, MatchNotFoundError } from "./simulatorRunner.js";
import type { BallRow } from "./types.js";

export function createApp(pool: Pool, publish?: PublishBall) {
  const app = express();
  const db = drizzle(pool);
  const store = createBallStore(db);

  app.use("/api/auth", authRouter(db));

  app.post<{ id: string }>("/api/matches/:id/simulate", requireAuth(db, "admin"), async (req, res) => {
    const runner = createSimulatorRunner(pool, { matchId: req.params.id, publish });
    try {
      res.json(await runner.tick());
    } catch (error) {
      if (!(error instanceof MatchNotFoundError)) throw error;
      res.status(404).json({ error: "Match not found" });
    }
  });

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/api/matches", async (_req, res) => {
    // One statement gives match metadata and balls a consistent SQL snapshot.
    const rows = await db.select({ match: matches, ball: balls }).from(matches)
      .leftJoin(balls, eq(balls.matchId, matches.id))
      .orderBy(asc(matches.id), asc(balls.seq));
    const current = new Map<string, { match: typeof matches.$inferSelect; inningsBalls: BallRow[] }>();
    for (const { match, ball } of rows) {
      let entry = current.get(match.id);
      if (!entry) {
        entry = { match, inningsBalls: [] };
        current.set(match.id, entry);
      }
      if (!ball) continue;
      // Innings numbers repeat when the simulator loops. Keep only the latest
      // contiguous innings, including zero balls immediately after a transition.
      if (ball.innings !== match.currentInnings) entry.inningsBalls = [];
      else entry.inningsBalls.push(ball);
    }
    res.json([...current.values()].map(({ match, inningsBalls }) => ({
      ...match, score: computeScore(inningsBalls)
    })));
  });

  app.get("/api/matches/:id/balls", async (req, res) => {
    const cursor = parseSince(req.query.since ?? "0");
    if (cursor === undefined) {
      res.status(400).json({ error: "since must be a non-negative PostgreSQL integer" });
      return;
    }
    const saved = await store.after(req.params.id, cursor);
    res.json({ balls: saved });
  });

  const handleError: ErrorRequestHandler = (_error, _req, res, _next) => {
    res.status(500).json({ error: "Internal server error" });
  };
  app.use(handleError);
  return app;
}
