import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { balls, matches } from "./schema.js";

export async function resetMatch(pool: Pool, matchId: string): Promise<number> {
  const db = drizzle(pool);
  return db.transaction(async (tx) => {
    const [match] = await tx.select({ id: matches.id }).from(matches)
      .where(eq(matches.id, matchId)).for("update");
    if (!match) throw new Error(`Match ${matchId} does not exist`);

    const deleted = await tx.delete(balls).where(eq(balls.matchId, matchId))
      .returning({ id: balls.id });
    await tx.update(matches).set({ status: "live", currentInnings: 1 })
      .where(eq(matches.id, matchId));
    return deleted.length;
  });
}
