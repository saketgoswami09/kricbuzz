import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import request from "supertest";
import { afterAll, afterEach, beforeEach, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { resetMatch } from "../src/resetDemo.js";
import { balls, matches, sessions, users } from "../src/schema.js";
import { createSimulatorRunner } from "../src/simulatorRunner.js";
import { createInitialState, createSeededRng, generateBall } from "../src/simulator.js";

const pool = new Pool({
  connectionString: process.env.TEST_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz"
});
const db = drizzle(pool);
const app = createApp(pool);
const first = { innings: 1, over: 0, bucket: "0-5" };
const userIds: string[] = [];
let matchId: string;
let path: string;
let seq: number;

async function fan(name = "Asha") {
  const { body } = await request(app).post("/api/auth/signup").send({
    name, email: `${randomUUID()}@example.org`, password: "test password"
  }).expect(201);
  const userId: string = body.user.id;
  userIds.push(userId);
  return {
    userId, name, token: body.token,
    predict: (payload: object, base = path) => request(app).post(base + "/predictions")
      .set("Authorization", `Bearer ${body.token}`).send(payload)
  };
}

async function leaderboard() {
  return (await request(app).get(path + "/leaderboard").expect(200)).body;
}

async function deliver(innings: number, over: number, runs: number[], extras: Partial<typeof balls.$inferInsert> = {}) {
  await db.insert(balls).values(runs.map((runsBat, index) => ({
    matchId, innings, over, seq: ++seq, ballInOver: index + 1, batter: "Batter", bowler: "Bowler",
    runsBat, extrasType: "none" as const, extrasRuns: 0, isLegal: true, isWicket: false, ...extras
  })));
}

beforeEach(async () => {
  matchId = randomUUID();
  path = "/api/matches/" + matchId;
  seq = 0;
  await db.insert(matches).values({ id: matchId, currentInnings: 1, status: "live" });
});

afterEach(async () => {
  await db.delete(balls).where(eq(balls.matchId, matchId));
  await db.delete(matches).where(eq(matches.id, matchId));
  await db.delete(users).where(inArray(users.id, userIds));
  userIds.length = 0;
});

afterAll(async () => pool.end());

it("requires a live fan session and checks the current role", async () => {
  const player = await fan();
  const endpoint = path + "/predictions";
  await request(app).post(endpoint).send(first).expect(401);
  await request(app).post(endpoint).set("Authorization", "Bearer " + "0".repeat(64)).send(first).expect(401);
  await db.update(users).set({ role: "admin" }).where(eq(users.id, player.userId));
  await player.predict({ ...first, role: "fan" }).expect(403);
  await db.update(sessions).set({ expiresAt: new Date(0) }).where(eq(sessions.userId, player.userId));
  await player.predict(first).expect(401);
});

it("validates the payload and rejects unknown matches", async () => {
  const player = await fan();
  for (const invalid of [
    { bucket: "5-10" }, { bucket: "11" }, { bucket: ["0-5"] }, { bucket: null },
    { innings: 0 }, { innings: "1" }, { over: -1 }, { over: 0.5 }, { over: "0" }, { over: 2147483648 }
  ]) {
    await player.predict({ ...first, ...invalid }).expect(400);
  }
  await player.predict({}).expect(400);
  await player.predict({ ...first, bucket: undefined }).expect(400);
  await player.predict({ ...first, bucket: " 11+" }).expect(400);
  await player.predict(first).send({ bucket: "x".repeat(9000) }).expect(413);
  await player.predict(first, path + "-missing").expect(404);
  await request(app).get(path + "-missing/leaderboard").expect(404);
  expect(await leaderboard()).toEqual([]);
});

it("returns 400 for malformed JSON", async () => {
  const player = await fan();
  await request(app).post(path + "/predictions").set("Authorization", `Bearer ${player.token}`)
    .type("json").send('{"innings":').expect(400);
});

it("checks the committed first ball when a simulator tick holds the match lock", async () => {
  const player = await fan();
  const { pending } = await db.transaction(async tx => {
    await tx.select().from(matches).where(eq(matches.id, matchId)).for("update");
    await tx.insert(balls).values({
      matchId, seq: 1, innings: 1, over: 0, ballInOver: 1, batter: "Batter", bowler: "Bowler",
      runsBat: 0, extrasType: "none", extrasRuns: 0, isLegal: true, isWicket: false
    });
    const pending = player.predict(first).expect(409).then(response => response.body);
    await expect.poll(async () => {
      const { rows } = await tx.execute(
        "select pid from pg_locks where not granted and pg_backend_pid() = any(pg_blocking_pids(pid))"
      );
      return rows.length;
    }).toBe(1);
    return { pending };
  });
  expect((await pending).error).toMatch(/started/i);
});

it("scores over zero independently in innings one and three across a runner restart", async () => {
  const player = await fan();
  await player.predict(first).expect(201);
  const rng = createSeededRng(42);
  let state = createInitialState();
  const history = [];
  for (let seq = 1; seq <= 300 && state.innings < 3; seq++) {
    const next = generateBall(state, rng);
    history.push({ ...next.ball, matchId, seq });
    state = next.state;
  }
  expect(state.innings).toBe(3);
  await db.insert(balls).values(history);
  await db.update(matches).set({ currentInnings: 3 }).where(eq(matches.id, matchId));
  const initial = await leaderboard();
  const firstRuns = history.filter(ball => ball.innings === 1 && ball.over === 0)
    .reduce((runs, ball) => runs + ball.runsBat + ball.extrasRuns, 0);
  const firstPoints = firstRuns <= 5 ? 10 : firstRuns <= 10 ? 3 : 0;
  expect(initial).toEqual([{ userId: player.userId, name: player.name, points: firstPoints }]);
  await player.predict(first).expect(409);
  await player.predict({ ...first, innings: 3, bucket: "6-10" }).expect(201);
  const runner = createSimulatorRunner(pool, { matchId, seed: 42 });
  const opening = await runner.tick();
  expect(opening).toMatchObject({ seq: history.length + 1, ball: { innings: 3, over: 0, ballInOver: 1 } });
  await player.predict({ ...first, innings: 3 }).expect(409);
  expect(await leaderboard()).toEqual(initial);
  let legal = Number(opening.ball.isLegal);
  let runs = opening.ball.runsBat + opening.ball.extrasRuns;
  while (legal < 6) {
    const { ball } = await runner.tick();
    expect(ball).toMatchObject({ innings: 3, over: 0 });
    legal += Number(ball.isLegal);
    runs += ball.runsBat + ball.extrasRuns;
  }
  const points = runs >= 6 && runs <= 10 ? 10 : 3;
  expect(await leaderboard()).toEqual([{ userId: player.userId, name: player.name, points: firstPoints + points }]);
});

it("preserves first-cycle points when recovering a legacy match mid-innings", async () => {
  const player = await fan();
  await player.predict(first).expect(201);
  await deliver(1, 0, [1, 1, 1, 1, 1, 0]);
  await deliver(2, 0, [0, 0, 0, 0, 0, 0]);
  await deliver(1, 0, [6, 6, 6, 6, 6, 6]);
  const expected = [{ userId: player.userId, name: player.name, points: 10 }];
  expect(await leaderboard()).toEqual(expected);
  // A fan can reach the server before the upgraded simulator's first tick.
  await player.predict({ ...first, innings: 3 }).expect(409);
  const runner = createSimulatorRunner(pool, { matchId });
  expect(await runner.tick()).toMatchObject({ seq: 19, ball: { innings: 3, over: 1, ballInOver: 1 } });
  expect(await leaderboard()).toEqual(expected);
  await player.predict({ ...first, innings: 3, over: 2 }).expect(201);
});

it("does not combine partial overs across simulator cycles", async () => {
  const player = await fan();
  await player.predict(first).expect(201);
  await deliver(1, 0, [1, 1, 1]);
  await deliver(2, 0, [1, 1, 1, 1, 1, 1]);
  await deliver(3, 0, [1, 1, 1, 1, 1, 1]);
  expect(await leaderboard()).toEqual([]);
});

it("keeps the original prediction across concurrent duplicates and permits distinct keys", async () => {
  const player = await fan();
  const results = await Promise.all([player.predict(first), player.predict(first)]);
  expect(results.map(result => result.status).sort()).toEqual([201, 409]);
  const duplicate = await player.predict({ ...first, bucket: "11+" }).expect(409);
  expect(duplicate.body.error).toMatch(/already/i);
  await player.predict({ ...first, over: 1, bucket: "6-10" }).expect(201);
  await player.predict({ ...first, innings: 2, bucket: "11+" }).expect(201);
  await deliver(1, 0, [1, 1, 1, 1, 1, 0]);
  expect(await leaderboard()).toEqual([{ userId: player.userId, name: player.name, points: 10 }]);
});

it("locks an over on its first persisted wide and isolates innings and matches", async () => {
  const player = await fan();
  await deliver(1, 0, [0], { isLegal: false, extrasType: "wide", extrasRuns: 1 });
  const locked = await player.predict(first).expect(409);
  expect(locked.body.error).toMatch(/started/i);
  await player.predict({ ...first, innings: 2 }).expect(201);
  await player.predict({ ...first, over: 1 }).expect(201);
  const other = randomUUID();
  await db.insert(matches).values({ id: other, currentInnings: 1, status: "live" });
  try {
    await player.predict(first, "/api/matches/" + other).expect(201);
    expect(await leaderboard()).toEqual([]);
  } finally {
    await db.delete(matches).where(eq(matches.id, other));
  }
});

it("waits for six legal deliveries and counts bat runs and extras once, even after a loop", async () => {
  const player = await fan();
  await player.predict({ ...first, bucket: "6-10" }).expect(201);
  await deliver(1, 0, [0], { extrasType: "wide", extrasRuns: 1, isLegal: false });
  await deliver(1, 0, [2], { extrasType: "no_ball", extrasRuns: 2, isLegal: false });
  await deliver(1, 0, [1, 0, 0, 0, 0]);
  expect(await leaderboard()).toEqual([]);
  await deliver(1, 0, [0]);
  await deliver(2, 0, [6, 6, 6, 6, 6, 6]);
  await deliver(3, 0, [6, 6, 6, 6, 6, 6]);
  expect(await leaderboard()).toEqual([{ userId: player.userId, name: player.name, points: 10 }]);
  await resetMatch(pool, matchId);
  expect(await leaderboard()).toEqual([]);
  await player.predict(first).expect(201);
});

it.each([
  [5, [10, 3, 0]], [6, [3, 10, 3]], [10, [3, 10, 3]], [11, [0, 3, 10]]
] as const)("scores all three buckets at %i runs and orders ties by user ID", async (runs, scores) => {
  const players = await Promise.all(["0-5", "6-10", "11+"].map(async bucket => {
    const player = await fan();
    await player.predict({ ...first, bucket }).expect(201);
    return player;
  }));
  await deliver(1, 0, [runs - 5, 5, 0, 0, 0, 0]);
  const expected = players.map(({ userId, name }, index) => ({ userId, name, points: scores[index] }))
    .sort((a, b) => b.points - a.points || a.userId.localeCompare(b.userId));
  expect(await leaderboard()).toEqual(expected);
});

it("adds completed overs across innings without counting a partial over", async () => {
  const player = await fan();
  await player.predict(first).expect(201);
  await player.predict({ ...first, innings: 2 }).expect(201);
  await player.predict({ ...first, innings: 2, over: 1 }).expect(201);
  await deliver(1, 0, [0, 0, 0, 0, 0, 0]);
  await deliver(2, 0, [6, 0, 0, 0, 0, 0]);
  await deliver(2, 1, [0, 0, 0]);
  expect(await leaderboard()).toEqual([{ userId: player.userId, name: player.name, points: 13 }]);
});
