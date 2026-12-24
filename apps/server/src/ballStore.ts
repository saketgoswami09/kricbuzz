import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { balls, matches } from "./schema.js";

export function parseSince(value: unknown): number | undefined {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return;
  const seq = Number(value);
  if (seq <= 2147483647) return seq;
}

export function createBallStore(db: NodePgDatabase) {
  return {
    async matchExists(matchId: string) {
      const [match] = await db.select({ id: matches.id }).from(matches).where(eq(matches.id, matchId));
      return !!match;
    },
    async heads(matchIds: string[]) {
      // One indexed lookup per active match, in a single round trip regardless of fan count.
      const latest = db.select({ seq: balls.seq }).from(balls)
        .where(eq(balls.matchId, matches.id)).orderBy(desc(balls.seq)).limit(1).as("latest");
      return db.select({ matchId: matches.id, seq: latest.seq }).from(matches)
        .innerJoinLateral(latest, sql`true`).where(inArray(matches.id, matchIds));
    },
    async after(matchId: string, since: number, limit?: number) {
      const query = db.select().from(balls)
        .where(and(eq(balls.matchId, matchId), gt(balls.seq, since)))
        .orderBy(asc(balls.seq));
      return limit === undefined ? query : query.limit(limit);
    }
  };
}
