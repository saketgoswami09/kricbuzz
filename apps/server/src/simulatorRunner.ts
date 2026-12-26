import { and, desc, eq, inArray } from "drizzle-orm";
import { setTimeout as delay } from "node:timers/promises";
import { drizzle } from "drizzle-orm/node-postgres";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import type { PublishBall } from "./ballEvents.js";
import type { PublishCommentary } from "./commentary.js";
import type { NotifyWicket } from "./push.js";
import { computeScore, countsAsWicket } from "./computeScore.js";
import { recoverInnings } from "./matchInnings.js";
import { balls, matches } from "./schema.js";
import { advanceState, battingOrder, createInitialState, createSeededRng, generateBall, isChase } from "./simulator.js";
import type { GeneratedBall, SimulatorState } from "./simulator.js";

export class MatchNotFoundError extends Error {}

async function recoverState(tx: NodePgDatabase, matchId: string, innings: number): Promise<SimulatorState> {
  const chase = isChase(innings);
  const saved = await tx.select().from(balls).where(and(
    eq(balls.matchId, matchId), inArray(balls.innings, chase ? [innings - 1, innings] : [innings])
  )).orderBy(balls.seq);
  const active = saved.filter(ball => ball.innings === innings);
  const target = chase ? computeScore(saved.filter(ball => ball.innings === innings - 1)).runs + 1 : null;
  const last = active.pop();
  if (!last) return { ...createInitialState(innings), target };

  // Restore the pair at delivery time, then apply the same transition as a live tick.
  const { runs, wickets, legalBalls } = computeScore(active);
  const order = battingOrder(innings);
  const dismissed = new Set(active.filter(countsAsWicket).map(ball => ball.batter)
    .filter(name => order.includes(name)));
  // Legacy placeholder dismissals consume positions in the original batting order.
  const available = order.filter(name => !dismissed.has(name)).slice(wickets - dismissed.size);
  const striker = available.includes(last.batter) ? last.batter : available[0];
  const partners = available.filter(name => name !== striker);
  const nonStriker = last.nonStriker && partners.includes(last.nonStriker) ? last.nonStriker : partners[0];
  const remaining = partners.filter(name => name !== nonStriker);
  const freeHit = last.freeHit || (last.nonStriker === null && last.extrasType === "wide" &&
    active.filter(ball => ball.extrasType !== "wide").at(-1)?.extrasType === "no_ball");
  return advanceState(
    { innings, runs, wickets, legalBalls, target, striker, nonStriker, remaining, freeHit },
    { ...last, nonStriker, freeHit }
  );
}

export function createSimulatorRunner(pool: Pool, options: {
  matchId?: string; seed?: number; publish?: PublishBall; comment?: PublishCommentary; notify?: NotifyWicket
} = {}) {
  const matchId = options.matchId ?? "demo";
  const seed = options.seed ?? 1;
  const db = drizzle(pool);
  let cachedSeq = 0;
  let cachedState: SimulatorState = createInitialState();

  return {
    async tick(): Promise<{ seq: number; ball: GeneratedBall }> {
      const result = await db.transaction(async (tx) => {
        const [match] = await tx.select().from(matches).where(eq(matches.id, matchId)).for("update");
        if (!match) throw new MatchNotFoundError(`Match ${matchId} does not exist`);

        const [latest] = await tx.select({ seq: balls.seq }).from(balls)
          .where(eq(balls.matchId, matchId)).orderBy(desc(balls.seq)).limit(1);
        const seq = (latest?.seq ?? 0) + 1;

        let state = cachedState;
        if (cachedSeq !== seq - 1 || state.innings !== match.currentInnings) {
          const innings = latest
            ? await recoverInnings(tx, matchId, match.currentInnings)
            : match.currentInnings;
          state = await recoverState(tx, matchId, innings);
        }

        const next = generateBall(state, createSeededRng(seed, seq - 1));
        const [saved] = await tx.insert(balls).values({ matchId, seq, ...next.ball }).returning();
        await tx.update(matches).set({ currentInnings: next.state.innings }).where(eq(matches.id, matchId));
        return { seq, ball: next.ball, state: next.state, saved };
      });

      cachedSeq = result.seq;
      cachedState = result.state;
      // The transaction has committed. A missed notification must never invite a retry of this tick.
      try {
        await options.publish?.({ matchId, seq: result.seq });
      } catch (error) {
        console.warn("Ball committed but notification failed", error);
      }
      const notify = options.notify;
      if (notify && countsAsWicket(result.saved)) {
        setImmediate(async () => {
          try {
            await notify(result.saved);
          } catch {
            console.warn("Wicket alerts unavailable", matchId, result.seq);
          }
        });
      }
      // Only the writer of the unique (matchId, seq) row schedules commentary.
      // Redis hints, replay and recovery never start another generation.
      const comment = options.comment;
      if (comment) {
        setImmediate(async () => {
          try {
            await comment(result.saved);
          } catch {
            console.warn("Commentary unavailable for committed ball", matchId, result.seq);
          }
        });
      }
      return { seq: result.seq, ball: result.ball };
    }
  };
}

export async function runSimulator(
  pool: Pool, signal: AbortSignal, publish: PublishBall, comment: PublishCommentary, matchId = "demo", notify?: NotifyWicket
): Promise<void> {
  const runner = createSimulatorRunner(pool, { publish, comment, matchId, notify });
  let nextDue = performance.now();
  while (!signal.aborted) {
    await runner.tick();
    if (signal.aborted) break;
    // Leave room for timer jitter and changes in transaction latency.
    nextDue += 2750;
    try {
      await delay(Math.max(0, nextDue - performance.now()), undefined, { signal });
    } catch (error) {
      if (!signal.aborted) throw error;
    }
  }
}
