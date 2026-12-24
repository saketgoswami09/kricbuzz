import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { balls, matches } from "../src/schema.js";
import { createInitialState, createSeededRng, generateBall } from "../src/simulator.js";
import { createSimulatorRunner, runSimulator } from "../src/simulatorRunner.js";
import { createApp } from "../src/app.js";
import request from "supertest";

const pool = new Pool({
  connectionString: process.env.TEST_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz"
});
const db = drizzle(pool);

afterAll(async () => pool.end());

describe("simulator runner", () => {
  it("keeps consecutive commits within three seconds when a later transaction takes longer", async () => {
    const matchId = `sim-${randomUUID()}`;
    await db.insert(matches).values({ id: matchId, status: "live", currentInnings: 1 });
    const controller = new AbortController();
    const commits: number[] = [];
    // Delay the third transaction before it reaches PostgreSQL.
    const connect = pool.connect.bind(pool);
    const acquire = vi.spyOn(pool, "connect").mockImplementation((async () => {
      if (commits.length === 2) await new Promise(resolve => setTimeout(resolve, 60));
      return connect();
    }) as typeof pool.connect);
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      await runSimulator(pool, controller.signal, async event => {
        expect(event.matchId).toBe(matchId);
        commits.push(performance.now());
        if (commits.length === 3) controller.abort();
      }, async () => {}, matchId);
      expect(commits).toHaveLength(3);
      expect(commits[2] - commits[1]).toBeLessThanOrEqual(3000);
    } finally {
      acquire.mockRestore();
      clearTimeout(timeout);
      await db.delete(balls).where(eq(balls.matchId, matchId));
      await db.delete(matches).where(eq(matches.id, matchId));
    }
  }, 12000);
  it("recovers legacy cycles and resumes the active innings without losing deliveries", async () => {
    const matchId = `sim-${randomUUID()}`;
    const seed = 42;
    const rng = createSeededRng(seed);
    let state = createInitialState();
    const history: (typeof balls.$inferInsert)[] = [];
    // Simulate the old runner's 1, 2, 1, 2 labels for two complete cycles.
    for (let seq = 1; seq <= 650 && state.innings < 5; seq++) {
      const next = generateBall(state, rng);
      history.push({ ...next.ball, matchId, seq, innings: (next.ball.innings - 1) % 2 + 1 });
      state = next.state;
    }
    await db.insert(matches).values({ id: matchId, status: "live", currentInnings: 1 });
    try {
      await db.insert(balls).values(history);
      const opening = generateBall(state, rng);
      const first = await createSimulatorRunner(pool, { matchId, seed }).tick();
      expect(first).toMatchObject({ seq: history.length + 1, ball: { innings: 5, over: 0, ballInOver: 1 } });
      expect(first.ball).toEqual(opening.ball);
      const saved = await db.select().from(balls).where(eq(balls.matchId, matchId)).orderBy(asc(balls.seq));
      expect(saved).toHaveLength(history.length + 1);
      expect(new Set(saved.map(row => row.innings))).toEqual(new Set([1, 2, 3, 4, 5]));
      expect(saved.slice(0, -1).map(row => ({ ...row, innings: (row.innings - 1) % 2 + 1 })))
        .toMatchObject(history);
      const second = await createSimulatorRunner(pool, { matchId, seed }).tick();
      const expected = generateBall(opening.state, rng);
      expect(second).toEqual({ seq: first.seq + 1, ball: expected.ball });
    } finally {
      await db.delete(balls).where(eq(balls.matchId, matchId));
      await db.delete(matches).where(eq(matches.id, matchId));
    }
  });

  it("recovers a later chase target and switches the scoreboard before the next delivery", async () => {
    const matchId = `sim-${randomUUID()}`;
    const seed = 42;
    const rng = createSeededRng(seed);
    let state = createInitialState();
    const history: (typeof balls.$inferInsert)[] = [];
    for (let seq = 1; seq <= 650 && state.innings < 4; seq++) {
      const next = generateBall(state, rng);
      history.push({ ...next.ball, matchId, seq });
      state = next.state;
    }
    expect(state.innings).toBe(4);
    await db.insert(matches).values({ id: matchId, status: "live", currentInnings: 4 });
    try {
      await db.insert(balls).values(history);
      let runner = createSimulatorRunner(pool, { matchId, seed });
      let seq = history.length;
      while (state.innings === 4) {
        if (state.legalBalls === 5) runner = createSimulatorRunner(pool, { matchId, seed });
        const expected = generateBall(state, rng);
        expect(await runner.tick()).toEqual({ seq: ++seq, ball: expected.ball });
        state = expected.state;
      }
      const response = await request(createApp(pool)).get("/api/matches").expect(200);
      expect(response.body.find((match: { id: string }) => match.id === matchId)).toMatchObject({
        currentInnings: 5, score: { runs: 0, wickets: 0, legalBalls: 0 }
      });
      expect(await createSimulatorRunner(pool, { matchId, seed }).tick()).toMatchObject({
        seq: seq + 1, ball: { innings: 5, over: 0, ballInOver: 1 }
      });
    } finally {
      await db.delete(balls).where(eq(balls.matchId, matchId));
      await db.delete(matches).where(eq(matches.id, matchId));
    }
  });

  it("publishes only committed sequences and keeps a successful tick if Redis fails", async () => {
    const matchId = `sim-${randomUUID()}`;
    const visible: number[] = [];
    const publish = vi.fn(async () => {
      // A separate connection cannot see an uncommitted insert.
      const rows = await db.select().from(balls).where(eq(balls.matchId, matchId));
      visible.push(...rows.map(row => row.seq));
      throw new Error("Redis unavailable");
    });
    const runner = createSimulatorRunner(pool, { matchId, publish });
    await expect(runner.tick()).rejects.toThrow("does not exist");
    expect(publish).not.toHaveBeenCalled();
    await db.insert(matches).values({ id: matchId, status: "live", currentInnings: 1 });
    try {
      await expect(runner.tick()).resolves.toMatchObject({ seq: 1 });
      expect(publish).toHaveBeenCalledExactlyOnceWith({ matchId, seq: 1 });
      expect(visible).toEqual([1]);
    } finally {
      await db.delete(balls).where(eq(balls.matchId, matchId));
      await db.delete(matches).where(eq(matches.id, matchId));
    }
  });

  it("only schedules the committed row and isolates commentary publication failures", async () => {
    const matchId = `sim-${randomUUID()}`;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const comment = vi.fn().mockRejectedValue(new Error("Redis unavailable"));
    const publish = vi.fn().mockResolvedValue(undefined);
    const runner = createSimulatorRunner(pool, { matchId, publish, comment });
    try {
      await expect(runner.tick()).rejects.toThrow("does not exist");
      await db.insert(matches).values({ id: matchId, status: "live", currentInnings: 1 });
      await expect(runner.tick()).resolves.toMatchObject({ seq: 1 });
      await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(1));
      const [row] = await db.select().from(balls).where(eq(balls.matchId, matchId));
      expect(comment).toHaveBeenCalledExactlyOnceWith(row);
      expect(publish).toHaveBeenCalledBefore(comment);
    } finally {
      warn.mockRestore();
      await db.delete(balls).where(eq(balls.matchId, matchId));
      await db.delete(matches).where(eq(matches.id, matchId));
    }
  });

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

  it("follows one seeded stream across a runner restart", async () => {
    const matchId = `sim-${randomUUID()}`;
    const seed = 42;
    await db.insert(matches).values({ id: matchId, status: "live", currentInnings: 1 });
    try {
      let runner = createSimulatorRunner(pool, { matchId, seed });
      let state = createInitialState();
      const rng = createSeededRng(seed);
      for (let i = 0; i < 60; i++) {
        if (i === 30) runner = createSimulatorRunner(pool, { matchId, seed });
        const actual = await runner.tick();
        const expected = generateBall(state, rng);
        expect(actual.ball).toEqual(expected.ball);
        state = expected.state;
      }
    } finally {
      await db.delete(balls).where(eq(balls.matchId, matchId));
      await db.delete(matches).where(eq(matches.id, matchId));
    }
  });
});
