import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { balls, matches } from "../src/schema.js";
import { createSimulatorRunner } from "../src/simulatorRunner.js";

const pool = new Pool({
  connectionString: process.env.TEST_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz"
});
const db = drizzle(pool);

afterAll(async () => pool.end());

describe("simulator runner", () => {
  it("continues sequence numbers after a runner restart", async () => {
    const matchId = `sim-${randomUUID()}`;
    await db.insert(matches).values({ id: matchId, status: "live", currentInnings: 1 });
    try {
      await createSimulatorRunner(pool, { matchId, seed: 7 }).tick();
      await createSimulatorRunner(pool, { matchId, seed: 7 }).tick();
      const saved = await db.select({ seq: balls.seq }).from(balls).where(eq(balls.matchId, matchId));
      expect(saved.map((row) => row.seq).sort((a, b) => a - b)).toEqual([1, 2]);
    } finally {
      await db.delete(balls).where(eq(balls.matchId, matchId));
      await db.delete(matches).where(eq(matches.id, matchId));
    }
  });

  it("persists varied outcomes across ticks", async () => {
    const matchId = `sim-${randomUUID()}`;
    await db.insert(matches).values({ id: matchId, status: "live", currentInnings: 1 });
    try {
      const runner = createSimulatorRunner(pool, { matchId, seed: 7 });
      for (let i = 0; i < 20; i++) await runner.tick();
      const saved = await db.select({ runsBat: balls.runsBat, extrasRuns: balls.extrasRuns })
        .from(balls).where(eq(balls.matchId, matchId));
      expect(new Set(saved.map((row) => row.runsBat + row.extrasRuns)).size).toBeGreaterThan(1);
    } finally {
      await db.delete(balls).where(eq(balls.matchId, matchId));
      await db.delete(matches).where(eq(matches.id, matchId));
    }
  });
});
