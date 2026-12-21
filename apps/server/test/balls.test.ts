import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { balls } from "../src/schema.js";

const pool = new Pool({
  connectionString: process.env.TEST_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@localhost:54321/krikbuzz"
});
const db = drizzle(pool);

afterAll(async () => {
  await pool.end();
});

describe("balls table", () => {
  it("rejects a duplicate (match_id, seq)", async () => {
    const matchId = `test-${randomUUID()}`;
    const row = {
      matchId,
      seq: 1,
      innings: 1,
      over: 0,
      ballInOver: 1,
      batter: "Batter",
      bowler: "Bowler",
      runsBat: 1,
      extrasType: "none" as const,
      extrasRuns: 0,
      isLegal: true,
      isWicket: false,
      wicketType: null
    };

    let inserted = false;
    try {
      await db.insert(balls).values(row);
      inserted = true;
      await expect(db.insert(balls).values(row)).rejects.toMatchObject({ cause: { code: "23505" } });
    } finally {
      if (inserted) await db.delete(balls).where(eq(balls.matchId, matchId));
    }
  });
});
