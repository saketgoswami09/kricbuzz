import express from "express";
import type { ErrorRequestHandler } from "express";
import { and, asc, eq, gt } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { computeScore } from "./computeScore.js";
import { balls, matches } from "./schema.js";
import type { BallRow } from "./types.js";

export function createApp(pool: Pool) {
  const app = express();
  const db = drizzle(pool);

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
    const cursor = req.query.since ?? "0";
    if (typeof cursor !== "string" || !/^\d+$/.test(cursor) || Number(cursor) > 2147483647) {
      res.status(400).json({ error: "since must be a non-negative PostgreSQL integer" });
      return;
    }
    const saved = await db.select().from(balls)
      .where(and(eq(balls.matchId, req.params.id), gt(balls.seq, Number(cursor))))
      .orderBy(asc(balls.seq));
    res.json({ balls: saved });
  });

  const handleError: ErrorRequestHandler = (_error, _req, res, _next) => {
    res.status(500).json({ error: "Internal server error" });
  };
  app.use(handleError);
  return app;
}
