import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { createApp } from "../src/app.js";
import { balls, matches } from "../src/schema.js";

const pool = new Pool({
  connectionString: process.env.TEST_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz"
});
const db = drizzle(pool);
const app = createApp(pool);
const zeroScore = { runs: 0, wickets: 0, legalBalls: 0, overs: "0.0", runRate: 0 };

afterAll(async () => pool.end());

it("GET /api/health returns the exact health contract without querying PostgreSQL", async () => {
  const offlinePool = new Pool({ connectionString: "postgres://localhost:1/unavailable" });
  try {
    const response = await request(createApp(offlinePool)).get("/api/health").expect(200);
    expect(response.body).toEqual({ status: "ok" });
    expect(offlinePool.totalCount).toBe(0);
  } finally {
    await offlinePool.end();
  }
});

describe("read-only match API", () => {
  let matchId: string;
  let otherId: string;

  beforeEach(async () => {
    matchId = `api-${randomUUID()}`;
    otherId = `api-${randomUUID()}`;
    await db.insert(matches).values([
      { id: matchId, status: "live", currentInnings: 2 },
      { id: otherId, status: "scheduled", currentInnings: 1 }
    ]);
  });

  afterEach(async () => {
    await db.delete(balls).where(inArray(balls.matchId, [matchId, otherId]));
    await db.delete(matches).where(inArray(matches.id, [matchId, otherId]));
  });

  function ball(seq: number, values: Partial<typeof balls.$inferInsert> = {}): typeof balls.$inferInsert {
    return {
      matchId, seq, innings: 2, over: 0, ballInOver: 1,
      batter: "Batter", bowler: "Bowler", runsBat: 1, extrasType: "none",
      extrasRuns: 0, isLegal: true, isWicket: false, wicketType: null,
      ...values
    };
  }

  async function matchFromApi(id = matchId) {
    const response = await request(app).get("/api/matches").expect(200);
    expect(Array.isArray(response.body)).toBe(true);
    return response.body.find((match: { id: string }) => match.id === id);
  }

  it("uses India and Australia for the seeded demo without relabelling other matches", async () => {
    expect(await matchFromApi("demo")).toMatchObject({
      team1: "India", team2: "Australia",
      inningsScores: [{ battingTeam: "India" }, { battingTeam: "Australia" }]
    });
    expect(await matchFromApi(otherId)).toMatchObject({ team1: "Mumbai Mariners", team2: "Delhi Falcons" });
  });

  it("lists matches with metadata and a zero score when the current innings has no balls", async () => {
    await db.insert(balls).values(ball(1, { innings: 1, runsBat: 6 }));
    expect(await matchFromApi()).toMatchObject({
      id: matchId, status: "live", currentInnings: 2,
      createdAt: expect.any(String), score: zeroScore,
      team1: "Mumbai Mariners", team2: "Delhi Falcons",
      battingTeam: "Delhi Falcons", bowlingTeam: "Mumbai Mariners",
      inningsScores: [
        { innings: 1, battingTeam: "Mumbai Mariners", bowlingTeam: "Delhi Falcons", score: { runs: 6 } },
        { innings: 2, battingTeam: "Delhi Falcons", bowlingTeam: "Mumbai Mariners", score: zeroScore }
      ],
      target: 7, runsNeeded: 7, ballsRemaining: 120, currentRunRate: 0, requiredRunRate: 0.35,
      result: null, lastSeq: 1
    });
    expect(await matchFromApi(otherId)).toMatchObject({ id: otherId, score: zeroScore });
  });

  it("reports the chase equation without declaring a winner at level scores", async () => {
    await db.insert(balls).values([
      ball(1, { innings: 1, runsBat: 6 }),
      ball(2, { runsBat: 4 }),
      ball(3, { runsBat: 0, extrasType: "wide", extrasRuns: 1, isLegal: false }),
      ball(4, { runsBat: 0, extrasType: "no_ball", extrasRuns: 1, isLegal: false })
    ]);
    expect(await matchFromApi()).toMatchObject({
      target: 7, runsNeeded: 1, ballsRemaining: 119, currentRunRate: 36, requiredRunRate: 0.05,
      result: null, lastSeq: 4
    });
  });

  it.each([
    { runs: 6, wickets: 0, result: { type: "tie" } },
    { runs: 4, wickets: 0, result: { type: "win", winner: "Mumbai Mariners", runs: 2 } },
    { runs: 4, wickets: 10, result: { type: "win", winner: "Mumbai Mariners", runs: 2 } },
    { runs: 7, wickets: 0, result: { type: "win", winner: "Delhi Falcons", wickets: 10 } }
  ])("returns the completed result for $runs runs and $wickets wickets", async ({ runs, wickets, result }) => {
    const chase = Array.from({ length: wickets || 120 }, (_, i) => ball(i + 2, {
      runsBat: i === 0 ? Math.min(6, runs) : i === 119 ? Math.max(0, runs - 6) : 0,
      isWicket: wickets > 0, wicketType: wickets ? "caught" : null,
      over: Math.floor(i / 6), ballInOver: i % 6 + 1
    }));
    await db.insert(balls).values([ball(1, { innings: 1, runsBat: 6 }), ...chase]);
    await db.update(matches).set({ currentInnings: 3 }).where(eq(matches.id, matchId));
    expect(await matchFromApi()).toMatchObject({
      result, requiredRunRate: null, score: zeroScore,
      inningsScores: [{ innings: 1, score: { runs: 6 } }, { innings: 2, score: { runs, wickets } }]
    });
  });

  it("computes the current innings only, using isLegal and the existing wicket rules", async () => {
    await db.insert(balls).values([
      ball(1, { innings: 1, runsBat: 6 }),
      ball(2, { runsBat: 4 }),
      ball(3, { runsBat: 0, extrasType: "wide", extrasRuns: 1, isLegal: false,
        isWicket: true, wicketType: "hit_wicket" }),
      ball(4, { runsBat: 0, extrasType: "no_ball", extrasRuns: 3, isLegal: false,
        isWicket: true, wicketType: "caught" }),
      ball(5, { runsBat: 0, extrasType: "no_ball", extrasRuns: 1, isLegal: false,
        isWicket: true, wicketType: "run_out" }),
      ball(6, { runsBat: 0, isLegal: false }),
      ball(1, { matchId: otherId, innings: 1, runsBat: 6 })
    ]);
    expect((await matchFromApi()).score).toEqual({
      runs: 9, wickets: 1, legalBalls: 1, overs: "0.1", runRate: 54
    });
    await db.insert(balls).values(ball(7, { runsBat: 1 }));
    expect((await matchFromApi()).score).toEqual({
      runs: 10, wickets: 1, legalBalls: 2, overs: "0.2", runRate: 30
    });
  });

  it("reads only the last contiguous innings before a legacy runner has resumed", async () => {
    await db.insert(balls).values([
      ball(1, { innings: 1, runsBat: 6 }), ball(2, { runsBat: 6 }),
      ball(3, { innings: 1, runsBat: 4 }), ball(4, { runsBat: 2 })
    ]);
    expect(await matchFromApi()).toMatchObject({ score: { runs: 2 }, target: 5 });
    await db.update(matches).set({ currentInnings: 1 }).where(eq(matches.id, matchId));
    expect(await matchFromApi()).toMatchObject({
      score: zeroScore, result: null, target: null, runsNeeded: null, requiredRunRate: null,
      ballsRemaining: 120, battingTeam: "Mumbai Mariners", bowlingTeam: "Delhi Falcons"
    });
  });

  it("uses only the active innings across cycles and starts the next one empty", async () => {
    await db.insert(balls).values([
      ball(1, { innings: 1, runsBat: 6 }), ball(2, { runsBat: 6 }),
      ball(3, { innings: 3, runsBat: 4 }), ball(4, { innings: 4, runsBat: 2 })
    ]);
    await db.update(matches).set({ currentInnings: 4 }).where(eq(matches.id, matchId));
    expect((await matchFromApi()).score).toEqual({
      runs: 2, wickets: 0, legalBalls: 1, overs: "0.1", runRate: 12
    });
    // The runner advances currentInnings before the next innings' first ball.
    await db.update(matches).set({ currentInnings: 5 }).where(eq(matches.id, matchId));
    expect(await matchFromApi()).toMatchObject({
      score: zeroScore, result: null, target: null, inningsScores: [
        { innings: 5, score: zeroScore }, { innings: 6, score: zeroScore }
      ]
    });
    await db.insert(balls).values(ball(5, { innings: 5, runsBat: 1 }));
    expect((await matchFromApi()).score.runs).toBe(1);
  });

  it("replays every stored ball strictly after since, in sequence order and scoped to the match", async () => {
    await db.insert(balls).values([
      ball(3), ball(1, { innings: 1 }), ball(2), ball(4),
      ball(1, { matchId: otherId, innings: 1 })
    ]);
    const saved = await db.select().from(balls).where(eq(balls.matchId, matchId));
    const expected = JSON.parse(JSON.stringify([...saved].sort((a, b) => a.seq - b.seq)));
    const all = await request(app).get(`/api/matches/${matchId}/balls`).expect(200);
    expect(all.body).toEqual({ balls: expected });
    expect(all.body.balls[0].over).toBe(0);
    const replay = await request(app).get(`/api/matches/${matchId}/balls?since=1`).expect(200);
    expect(replay.body).toEqual({ balls: expected.slice(1) });
    for (const since of [4, 100]) {
      const empty = await request(app).get(`/api/matches/${matchId}/balls?since=${since}`).expect(200);
      expect(empty.body).toEqual({ balls: [] });
    }
    expect(await db.select().from(balls).where(eq(balls.matchId, matchId))).toEqual(saved);
  });

  it("returns an empty replay for an empty or unknown match", async () => {
    for (const id of [matchId, `missing-${randomUUID()}`]) {
      const response = await request(app).get(`/api/matches/${id}/balls?since=0`).expect(200);
      expect(response.body).toEqual({ balls: [] });
    }
  });

  it.each(["-1", "1.5", "abc", "", "1e2", "2147483648", "1&since=2"])(
    "rejects an invalid since cursor: %s", async (since) => {
      await request(app).get(`/api/matches/${matchId}/balls?since=${since}`).expect(400);
    }
  );
});
