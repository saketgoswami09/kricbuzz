import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { computeScore } from "./computeScore.js";
import { balls, matches } from "./schema.js";

export function parseSince(value: unknown): number | undefined {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return;
  const seq = Number(value);
  if (seq <= 2147483647) return seq;
}

export function createBallStore(db: NodePgDatabase) {
  return {
    async activeMatches(matchId?: string) {
      // Read the match and its current deliveries in one snapshot, including
      // legacy histories that reused innings 1 and 2 across cycles.
      const rows = await db.select({ match: matches, ball: balls }).from(matches)
        .leftJoin(balls, and(
          eq(balls.matchId, matches.id),
          eq(balls.innings, matches.currentInnings),
          sql`(${matches.currentInnings} > 2 OR ${balls.seq} > COALESCE((
            SELECT prior.seq FROM balls prior
            WHERE prior.match_id = ${matches.id} AND prior.innings <> ${matches.currentInnings}
            ORDER BY prior.seq DESC LIMIT 1
          ), 0))`
        ))
        .where(matchId === undefined ? undefined : eq(matches.id, matchId))
        .orderBy(asc(matches.id), asc(balls.seq));
      const current = new Map<string, {
        match: typeof matches.$inferSelect;
        inningsBalls: (typeof balls.$inferSelect)[];
      }>();
      for (const { match, ball } of rows) {
        let entry = current.get(match.id);
        if (!entry) {
          entry = { match, inningsBalls: [] };
          current.set(match.id, entry);
        }
        if (ball) entry.inningsBalls.push(ball);
      }
      return [...current.values()].map(({ match, inningsBalls }) => ({
        match, score: computeScore(inningsBalls), lastBall: inningsBalls.at(-1)
      }));
    },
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
