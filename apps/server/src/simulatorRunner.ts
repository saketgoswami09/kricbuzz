import { asc, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import type { PublishBall } from "./ballEvents.js";
import { balls, matches } from "./schema.js";
import { advanceState, createInitialState, createSeededRng, generateBall } from "./simulator.js";
import type { GeneratedBall, SimulatorState } from "./simulator.js";

export class MatchNotFoundError extends Error {}

export function createSimulatorRunner(pool: Pool, options: {
  matchId?: string; seed?: number; publish?: PublishBall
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
        if (cachedSeq !== seq - 1) {
          state = createInitialState();
          const saved = await tx.select().from(balls)
            .where(eq(balls.matchId, matchId)).orderBy(asc(balls.seq));
          for (const ball of saved) state = advanceState(state, ball);
        }

        const next = generateBall(state, createSeededRng(seed, seq - 1));
        await tx.insert(balls).values({ matchId, seq, ...next.ball });
        await tx.update(matches).set({ currentInnings: next.state.innings }).where(eq(matches.id, matchId));
        return { seq, ball: next.ball, state: next.state };
      });

      cachedSeq = result.seq;
      cachedState = result.state;
      // The transaction has committed. A missed notification must never invite a retry of this tick.
      try {
        await options.publish?.({ matchId, seq: result.seq });
      } catch (error) {
        console.warn("Ball committed but notification failed", error);
      }
      return { seq: result.seq, ball: result.ball };
    }
  };
}

export async function runSimulator(pool: Pool, signal: AbortSignal, publish: PublishBall): Promise<void> {
  const runner = createSimulatorRunner(pool, { publish });
  let nextDue = Date.now();
  while (!signal?.aborted) {
    await runner.tick();
    nextDue += 3000;
    const waitMs = Math.max(0, nextDue - Date.now());
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, waitMs);
      signal?.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
    });
  }
}
