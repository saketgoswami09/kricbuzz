import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { balls, matches } from "../src/schema.js";
import { resetMatch } from "../src/resetDemo.js";

const pool = new Pool({
  connectionString: process.env.TEST_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz"
});
const db = drizzle(pool);

afterAll(async () => pool.end());

describe("demo reset", () => {
  it("deletes a match's balls and restores live innings one", async () => {
    const matchId = `reset-${randomUUID()}`;
    await db.insert(matches).values({ id: matchId, status: "finished", currentInnings: 2 });
    try {
      await db.insert(balls).values({
        matchId, seq: 1, innings: 2, over: 0, ballInOver: 1,
        batter: "Batter", bowler: "Bowler", runsBat: 1, extrasType: "none",
        extrasRuns: 0, isLegal: true, isWicket: false, wicketType: null
      });

      await resetMatch(pool, matchId);

      expect(await db.select().from(balls).where(eq(balls.matchId, matchId))).toEqual([]);
      const [match] = await db.select().from(matches).where(eq(matches.id, matchId));
      expect(match).toMatchObject({ status: "live", currentInnings: 1 });
    } finally {
      await db.delete(balls).where(eq(balls.matchId, matchId));
      await db.delete(matches).where(eq(matches.id, matchId));
    }
  });
});
