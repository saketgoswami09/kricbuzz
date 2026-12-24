import express from "express";
import type { ErrorRequestHandler } from "express";
import { and, asc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { authRouter, requireAuth } from "./auth.js";
import type { PublishBall } from "./ballEvents.js";
import { createBallStore, parseSince } from "./ballStore.js";
import { chatRouter, type ChatServices } from "./chat.js";
import { computeScore } from "./computeScore.js";
import { predictionsRouter } from "./predictions.js";
import { balls, matches } from "./schema.js";
import { createSimulatorRunner, MatchNotFoundError } from "./simulatorRunner.js";
import type { BallRow } from "./types.js";

export function createApp(pool: Pool, publish?: PublishBall, chat?: ChatServices) {
  const app = express();
  const db = drizzle(pool);
  const store = createBallStore(db);

  app.use("/api/auth", authRouter(db));
  app.use("/api/matches", predictionsRouter(db));
  app.use("/api/matches", chatRouter(db, chat));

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
      .leftJoin(balls, and(
        eq(balls.matchId, matches.id),
        eq(balls.innings, matches.currentInnings),
        // Before the first upgraded tick, legacy matches can still reuse 1 and 2.
        sql`(${matches.currentInnings} > 2 OR ${balls.seq} > COALESCE((
          SELECT prior.seq FROM balls prior
          WHERE prior.match_id = ${matches.id} AND prior.innings <> ${matches.currentInnings}
          ORDER BY prior.seq DESC LIMIT 1
        ), 0))`
      ))
      .orderBy(asc(matches.id), asc(balls.seq));
    const current = new Map<string, { match: typeof matches.$inferSelect; inningsBalls: BallRow[] }>();
    for (const { match, ball } of rows) {
      let entry = current.get(match.id);
      if (!entry) {
        entry = { match, inningsBalls: [] };
        current.set(match.id, entry);
      }
      if (ball) entry.inningsBalls.push(ball);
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
