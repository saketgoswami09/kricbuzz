import express from "express";
import type { ErrorRequestHandler } from "express";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { askHandler } from "./ask.js";
import { authRouter, jsonBody, requireAuth } from "./auth.js";
import type { PublishBall } from "./ballEvents.js";
import { createBallStore, parseSince } from "./ballStore.js";
import { chatRouter, type ChatServices } from "./chat.js";
import { createCommentaryPublisher } from "./commentary.js";
import { predictionsRouter } from "./predictions.js";
import { createSimulatorRunner, MatchNotFoundError } from "./simulatorRunner.js";

export function createApp(pool: Pool, publish?: PublishBall, services: Partial<ChatServices> = {}) {
  const app = express();
  const db = drizzle(pool);
  const store = createBallStore(db);
  const comment = services.redis && createCommentaryPublisher(services.redis, services.llm);

  app.use("/api/auth", authRouter(db));
  app.use("/api/matches", predictionsRouter(db));
  app.use("/api/matches", chatRouter(db, services.redis ? { redis: services.redis, llm: services.llm } : undefined));
  app.post("/api/matches/:id/ask", jsonBody, askHandler(store, services.llm));

  app.post<{ id: string }>("/api/matches/:id/simulate", requireAuth(db, "admin"), async (req, res) => {
    const runner = createSimulatorRunner(pool, { matchId: req.params.id, publish, comment });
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
    const current = await store.activeMatches();
    res.json(current.map(({ match, lastBall, ...state }) => ({ ...match, ...state })));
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
