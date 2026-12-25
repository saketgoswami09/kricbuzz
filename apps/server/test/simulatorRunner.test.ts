import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { balls, matches } from "../src/schema.js";
import { createInitialState, createSeededRng, generateBall, squads } from "../src/simulator.js";
import { createSimulatorRunner, runSimulator } from "../src/simulatorRunner.js";
import { createApp } from "../src/app.js";
import request from "supertest";

const pool = new Pool({
  connectionString: process.env.TEST_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz"
});
const db = drizzle(pool);

afterAll(async () => pool.end());

describe("simulator runner", () => {
  it("recovers a pending free hit after a legacy no-ball and wide without a recorded partner", async () => {
    const matchId = `sim-${randomUUID()}`;
    await db.insert(matches).values({ id: matchId, status: "live", currentInnings: 1 });
    try {
      const legacy = { matchId, innings: 1, over: 0, ballInOver: 1, batter: squads[0][0],
        bowler: squads[1][6], runsBat: 0, extrasRuns: 1, isLegal: false, isWicket: false };
      await db.insert(balls).values([
        { ...legacy, seq: 1, extrasType: "no_ball" }, { ...legacy, seq: 2, extrasType: "wide" }
      ]);
      expect(await createSimulatorRunner(pool, { matchId }).tick()).toMatchObject({
        seq: 3, ball: { freeHit: true, batter: squads[0][0], nonStriker: squads[0][1], ballInOver: 1 }
      });
    } finally {
      await db.delete(balls).where(eq(balls.matchId, matchId));
      await db.delete(matches).where(eq(matches.id, matchId));
    }
  });

  it("resumes both ends and the pending free hit through a no-ball and wide across restarts", async () => {
    const matchId = `sim-${randomUUID()}`;
    await db.insert(matches).values({ id: matchId, status: "live", currentInnings: 1 });
    try {
      const [first, second] = squads[0];
      const tick = () => createSimulatorRunner(pool, { matchId, seed: 1 }).tick();
      await tick();
      await tick();
      expect(await tick()).toMatchObject({ seq: 3, ball: { batter: first, runsBat: 1 } });
      const pair = { batter: second, nonStriker: first, ballInOver: 4 };
      expect(await tick()).toMatchObject({ seq: 4, ball: { ...pair, extrasType: "no_ball", freeHit: false } });
      expect(await tick()).toMatchObject({ seq: 5, ball: { ...pair, extrasType: "wide", freeHit: true } });
      expect(await tick()).toMatchObject({ seq: 6, ball: { ...pair, isLegal: true, freeHit: true } });
      expect(await tick()).toMatchObject({ seq: 7, ball: { ...pair, ballInOver: 5, freeHit: false } });
      const { body } = await request(createApp(pool)).get(`/api/matches/${matchId}/balls?since=4`).expect(200);
      expect(body.balls).toMatchObject([
        { seq: 5, ...pair, freeHit: true }, { seq: 6, ...pair, freeHit: true }, { seq: 7, freeHit: false }
      ]);
    } finally {
      await db.delete(balls).where(eq(balls.matchId, matchId));
      await db.delete(matches).where(eq(matches.id, matchId));
    }
  });

  it("uses saved player identities across restarts and skips an earlier dismissal in the lineup", async () => {
    const matchId = `sim-${randomUUID()}`;
    await db.insert(matches).values({ id: matchId, status: "live", currentInnings: 1 });
    try {
      const dismissal = generateBall(createInitialState(), () => 0.93).ball;
      const [first, second, third] = squads[0];
      await db.insert(balls).values([
        { ...dismissal, matchId, seq: 1, batter: second, nonStriker: first },
        { ...dismissal, matchId, seq: 2, batter: first, nonStriker: third, ballInOver: 2,
          extrasType: "no_ball", extrasRuns: 1, isLegal: false }
      ]);
      const tick = () => createSimulatorRunner(pool, { matchId }).tick();
      expect(await tick()).toMatchObject({ seq: 3, ball: { batter: first, nonStriker: third, ballInOver: 2 } });
      await db.insert(balls).values({ ...dismissal, matchId, seq: 4, batter: first, nonStriker: third, ballInOver: 3 });
      expect(await tick()).toMatchObject({ seq: 5, ball: { batter: squads[0][3], nonStriker: third, ballInOver: 4 } });
    } finally {
      await db.delete(balls).where(eq(balls.matchId, matchId));
      await db.delete(matches).where(eq(matches.id, matchId));
    }
  });

  it("recovers a dismissed player and the chase, then resets the lineup after a win", async () => {
    const matchId = `sim-${randomUUID()}`;
    await db.insert(matches).values({ id: matchId, status: "live", currentInnings: 2 });
    try {
      const first = generateBall(createInitialState(), () => 0).ball;
      const dismissal = generateBall(createInitialState(2), () => 0.93).ball;
      await db.insert(balls).values([
        { ...first, matchId, seq: 1, runsBat: 1 },
        { ...dismissal, matchId, seq: 2 },
        { ...dismissal, matchId, seq: 3, isLegal: false, extrasRuns: 1, extrasType: "no_ball",
          batter: squads[1][2], ballInOver: 2 }
      ]);
      const tick = () => createSimulatorRunner(pool, { matchId }).tick();
      const snapshot = async () => {
        const { body } = await request(createApp(pool)).get("/api/matches").expect(200);
        return body.find((row: { id: string }) => row.id === matchId);
      };
      expect(await snapshot()).toMatchObject({ target: 2, currentInnings: 2, runsNeeded: 1, result: null });
      expect(await tick()).toMatchObject({ seq: 4, ball: { batter: squads[1][2], bowler: squads[0][6] } });
      expect(await snapshot()).toMatchObject({
        currentInnings: 3, score: { runs: 0 }, result: { type: "win", winner: "Delhi Falcons", wickets: 9 },
        inningsScores: [{ innings: 1, score: { runs: 1 } }, { innings: 2, score: { wickets: 1 } }]
      });
      expect(await tick()).toMatchObject({ seq: 5, ball: { innings: 3, batter: squads[0][0], over: 0 } });
      expect(await snapshot()).toMatchObject({ result: null, currentInnings: 3 });
    } finally {
      await db.delete(balls).where(eq(balls.matchId, matchId));
      await db.delete(matches).where(eq(matches.id, matchId));
    }
  });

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
