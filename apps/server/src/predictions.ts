import { and, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import express from "express";
import type { RequestHandler } from "express";
import { jsonBody, requireAuth } from "./auth.js";
import { createBallStore } from "./ballStore.js";
import { recoverInnings } from "./matchInnings.js";
import { balls, matches, predictionBucket, predictions } from "./schema.js";

type Prediction = typeof predictions.$inferSelect;

function validInteger(value: unknown, minimum: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= minimum && value <= 2147483647;
}

async function submit(db: NodePgDatabase, prediction: Prediction) {
  const { matchId, innings, over } = prediction;
  return db.transaction(async tx => {
    // Serialize with simulator ticks and resets before checking for the first delivery.
    const [match] = await tx.select({ currentInnings: matches.currentInnings }).from(matches)
      .where(eq(matches.id, matchId)).for("update");
    if (!match) return { status: 404, error: "Match not found" };

    // A prediction can arrive before the upgraded runner's first tick.
    if (innings > 2 && match.currentInnings <= 2) {
      await recoverInnings(tx, matchId, match.currentInnings);
    }

    const [delivery] = await tx.select({ seq: balls.seq }).from(balls).where(and(
      eq(balls.matchId, matchId), eq(balls.innings, innings), eq(balls.over, over)
    )).limit(1);
    if (delivery) return { status: 409, error: "Over has already started" };

    const [saved] = await tx.insert(predictions).values(prediction)
      .onConflictDoNothing().returning({ userId: predictions.userId });
    if (!saved) return { status: 409, error: "Prediction already submitted" };
    return { status: 201 };
  });
}

async function leaderboard(db: NodePgDatabase, matchId: string) {
  // Until the first upgraded tick repairs legacy labels, a prediction belongs
  // to the first contiguous occurrence of its innings and over.
  const { rows } = await db.execute<{
    userId: string; name: string; bucket: Prediction["bucket"]; runs: number;
  }>(sql`
    WITH targets AS (
      SELECT DISTINCT innings, "over" FROM predictions WHERE match_id = ${matchId}
    ), deliveries AS (
      SELECT b.innings, b."over", b.seq, b.is_legal, b.runs_bat, b.extras_runs,
        min(b.seq) OVER (PARTITION BY b.innings, b."over") AS first_seq,
        row_number() OVER (PARTITION BY b.innings, b."over" ORDER BY b.seq) AS position
      FROM balls b JOIN targets USING (innings, "over")
      WHERE b.match_id = ${matchId}
    ), completed AS (
      SELECT innings, "over", sum(runs_bat + extras_runs)::int AS runs
      FROM deliveries
      WHERE seq = first_seq + position - 1
      GROUP BY innings, "over"
      HAVING count(*) FILTER (WHERE is_legal) = 6
    )
    SELECT p.user_id AS "userId", u.name, p.bucket, c.runs
    FROM predictions p
    JOIN completed c USING (innings, "over")
    JOIN users u ON u.id = p.user_id
    WHERE p.match_id = ${matchId}
  `);
  const scores = new Map<string, { userId: string; name: string; points: number }>();
  for (const row of rows) {
    const { runs } = row;
    const actual = runs <= 5 ? 0 : runs <= 10 ? 1 : 2;
    const distance = Math.abs(predictionBucket.enumValues.indexOf(row.bucket) - actual);
    const entry = scores.get(row.userId) ?? { userId: row.userId, name: row.name, points: 0 };
    entry.points += [10, 3, 0][distance];
    scores.set(row.userId, entry);
  }
  return [...scores.values()].sort((a, b) => b.points - a.points || a.userId.localeCompare(b.userId));
}

export function predictionsRouter(db: NodePgDatabase) {
  const router = express.Router();
  const store = createBallStore(db);
  const submitPrediction: RequestHandler<{ id: string }> = async (req, res) => {
    const { innings, over, bucket } = req.body ?? {};
    if (!validInteger(innings, 1) || !validInteger(over, 0) || !predictionBucket.enumValues.includes(bucket)) {
      res.status(400).json({ error: "Invalid innings, over or bucket" });
      return;
    }
    const result = await submit(db, { matchId: req.params.id, userId: res.locals.user.id, innings, over, bucket });
    if (result.error) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ innings, over, bucket });
  };
  router.post("/:id/predictions", requireAuth(db, "fan"), jsonBody, submitPrediction);

  router.get("/:id/leaderboard", async (req, res) => {
    if (!await store.matchExists(req.params.id)) {
      res.status(404).json({ error: "Match not found" });
      return;
    }
    res.json(await leaderboard(db, req.params.id));
  });
  return router;
}
