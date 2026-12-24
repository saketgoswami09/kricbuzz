import { eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { matches } from "./schema.js";

// Call with the match row locked. Older runners alternated 1 and 2. Number
// each contiguous innings once, preserving every delivery and its sequence.
export async function recoverInnings(tx: NodePgDatabase, matchId: string, current: number) {
  if (current > 2) return current;
  const { rows } = await tx.execute<{ last: number; innings: number }>(sql`
    WITH ordered AS (
      SELECT seq, innings, lag(innings) OVER (ORDER BY seq) AS previous
      FROM balls WHERE match_id = ${matchId}
    ), numbered AS (
      SELECT seq, innings AS original,
        1 + count(*) FILTER (WHERE innings <> previous) OVER (ORDER BY seq) AS innings
      FROM ordered
    ), repaired AS (
      UPDATE balls b SET innings = n.innings
      FROM numbered n
      WHERE b.match_id = ${matchId} AND b.seq = n.seq AND b.innings <> n.innings
    )
    SELECT original AS last, innings::int AS innings FROM numbered ORDER BY seq DESC LIMIT 1
  `);
  const latest = rows[0];
  if (!latest) return current;
  // The last ball can have ended the chase before the next innings has a row.
  const active = latest.innings + Number(current !== latest.last);
  if (active !== current) {
    await tx.update(matches).set({ currentInnings: active }).where(eq(matches.id, matchId));
  }
  return active;
}
