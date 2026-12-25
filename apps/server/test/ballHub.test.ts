import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WebSocket } from "ws";
import { createApp } from "../src/app.js";
import { ballPublisher, createBallRedis } from "../src/ballEvents.js";
import { attachBallHub } from "../src/ballHub.js";
import { createBallStore } from "../src/ballStore.js";
import { createCommentaryPublisher } from "../src/commentary.js";
import { balls, chatMessages, matches, users } from "../src/schema.js";
import { createSimulatorRunner } from "../src/simulatorRunner.js";
import { fakeLlm } from "./fakeLlm.js";

const pool = new Pool({
  connectionString: process.env.TEST_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz"
});
const db = drizzle(pool);
const redisUrl = process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:63791";
const channel = `test:balls:${randomUUID()}`;
const publisher = createBallRedis(redisUrl);
const publish = ballPublisher(publisher, channel);
const llm = fakeLlm();
const server = createServer(createApp(pool, publish, { redis: publisher, llm }));
const store = createBallStore(db);
let stopHub: () => void;
let matchId: string;
let otherId: string;
let url: string;

async function listen(instance: Server) {
  instance.listen(0, "127.0.0.1");
  await once(instance, "listening");
  const address = instance.address();
  if (!address || typeof address === "string") throw new Error("Expected a TCP server");
  return `ws://127.0.0.1:${address.port}/ws`;
}

beforeEach(async () => {
  matchId = `ws-${randomUUID()}`;
  otherId = `ws-${randomUUID()}`;
  await db.insert(matches).values([matchId, otherId].map(id => ({ id, status: "live", currentInnings: 1 })));
  stopHub = attachBallHub(server, store, { subscriber: createBallRedis(redisUrl), channel });
  url = await listen(server);
});

afterEach(async () => {
  vi.restoreAllMocks();
  stopHub();
  await new Promise<void>(resolve => server.close(() => resolve()));
  await db.delete(balls).where(inArray(balls.matchId, [matchId, otherId]));
  await db.delete(matches).where(inArray(matches.id, [matchId, otherId]));
});

afterAll(async () => {
  publisher.destroy();
  await pool.end();
});

function connect(since = 0, endpoint = url, id = matchId) {
  const socket = new WebSocket(`${endpoint}?matchId=${id}&since=${since}`);
  const messages: { type: string; seq: number; matchId: string }[] = [];
  socket.on("message", data => messages.push(JSON.parse(data.toString())));
  return {
    socket, messages,
    async expectBalls(...seqs: number[]) {
      await expect.poll(() => messages.map(message => message.seq), { timeout: 1000 }).toEqual(seqs);
      for (const message of messages) expect(message).toMatchObject({ type: "ball", matchId: id });
    }
  };
}

function ball(seq: number, id = matchId): typeof balls.$inferInsert {
  return {
    matchId: id, seq, innings: Math.floor((seq - 1) / 120) + 1,
    over: Math.floor((seq - 1) / 6) % 20, ballInOver: (seq - 1) % 6 + 1, batter: "A", bowler: "B",
    runsBat: 1, extrasType: "none", extrasRuns: 0, isLegal: true, isWicket: false
  };
}

it("shares the Express listener and replays only the requested match in ascending order", async () => {
  await request(server).get("/api/health").expect(200, { status: "ok" });
  await db.insert(balls).values([ball(3), ball(1), ball(1, otherId), ball(2)]);
  const fan = connect();
  await fan.expectBalls(1, 2, 3);
  const { body } = await request(server).get(`/api/matches/${matchId}/balls`).expect(200);
  expect(fan.messages).toEqual(body.balls.map((row: object) => ({ type: "ball", ...row })));
});

it("delivers committed simulator ticks to every live fan and excludes rolled-back rows", async () => {
  const runner = createSimulatorRunner(pool, { matchId });
  const a = connect();
  await runner.tick();
  await a.expectBalls(1);
  await createSimulatorRunner(pool, { matchId: otherId }).tick();
  let b!: ReturnType<typeof connect>;
  await expect(db.transaction(async tx => {
    await tx.insert(balls).values(ball(2));
    b = connect();
    await b.expectBalls(1);
    throw new Error("rollback");
  })).rejects.toThrow("rollback");
  const saved = await runner.tick();
  await Promise.all([a.expectBalls(1, 2), b.expectBalls(1, 2)]);
  expect(a.messages[1]).toMatchObject(saved.ball);
  expect(b.messages).toEqual(a.messages);
});

it("drains multiple pages of history before continuing from the last delivered row", async () => {
  const seqs = Array.from({ length: 513 }, (_, index) => index + 1);
  await db.insert(balls).values(seqs.map(seq => ball(seq)));
  const fan = connect();
  await fan.expectBalls(...seqs);
  await db.insert(balls).values(ball(514));
  await fan.expectBalls(...seqs, 514);
});

it("checks idle matches together and reads rows only for fans missing a commit", async () => {
  await db.insert(balls).values([ball(1), ball(1, otherId)]);
  const a = connect();
  const b = connect();
  const other = connect(0, url, otherId);
  await Promise.all([a.expectBalls(1), b.expectBalls(1), other.expectBalls(1)]);
  const heads = vi.spyOn(store, "heads");
  const reads = vi.spyOn(store, "after");
  await vi.waitFor(() => expect(heads).toHaveBeenCalledWith(expect.arrayContaining([matchId, otherId])));
  expect(heads.mock.calls[0][0]).toHaveLength(2);
  expect(reads).not.toHaveBeenCalled();
  await db.insert(balls).values(ball(2));
  await Promise.all([a.expectBalls(1, 2), b.expectBalls(1, 2)]);
  expect(reads).toHaveBeenCalledTimes(1);
  expect(other.messages).toHaveLength(1);
});

it("keeps the cursor while a socket has pending writes and catches up when it drains", async () => {
  await db.insert(balls).values(ball(1));
  const fan = connect();
  await fan.expectBalls(1);
  const backlog = vi.spyOn(WebSocket.prototype, "bufferedAmount", "get").mockReturnValue(1024 * 1024);
  await db.insert(balls).values([ball(2), ball(3)]);
  await vi.waitFor(() => expect(backlog).toHaveBeenCalled());
  expect(fan.messages).toHaveLength(1);
  backlog.mockRestore();
  await fan.expectBalls(1, 2, 3);
});

it("resumes strictly after the last received seq and stays live", async () => {
  const runner = createSimulatorRunner(pool, { matchId });
  await runner.tick();
  const first = connect();
  await first.expectBalls(1);
  first.socket.close();
  await once(first.socket, "close");
  await runner.tick();
  await runner.tick();
  const resumed = connect(first.messages[0].seq);
  await resumed.expectBalls(2, 3);
  await runner.tick();
  await resumed.expectBalls(2, 3, 4);
  expect(resumed.messages[2]).toMatchObject({
    seq: 4, batter: "Rohan Shah", nonStriker: "Aarav Mehta", extrasType: "no_ball", freeHit: false
  });
  await runner.tick();
  await resumed.expectBalls(2, 3, 4, 5);
  expect(resumed.messages[3]).toMatchObject({ seq: 5, freeHit: true, extrasType: "wide" });
});

describe("Redis fan-out between independent servers", () => {
  const remoteStore = createBallStore(db);
  let remoteUrl: string;
  let subscriber: ReturnType<typeof createBallRedis>;
  let runner: ReturnType<typeof createSimulatorRunner>;

  beforeEach(async () => {
    const remotePublisher = createBallRedis(redisUrl);
    const remote = createServer(createApp(pool, ballPublisher(remotePublisher, channel), {
      redis: remotePublisher, llm
    }));
    subscriber = createBallRedis(redisUrl);
    // Keep the safety check outside the test window so it cannot mask lost notifications.
    const stop = attachBallHub(remote, remoteStore, { subscriber, channel, recoveryMs: 60_000 });
    remoteUrl = await listen(remote);
    runner = createSimulatorRunner(pool, { matchId, publish });
    return async () => {
      stop();
      remotePublisher.destroy();
      await new Promise<void>(resolve => remote.close(() => resolve()));
    };
  });

  async function expectSubscribers(count: number) {
    await expect.poll(async () => (await publisher.pubSubNumSub(channel))[channel]).toBe(count);
  }

  it("delivers balls immediately across servers and associates delayed commentary only once with its own seq", async () => {
    await expectSubscribers(2);
    await db.insert(balls).values([ball(1), ball(1, otherId)]);
    const local = connect();
    const remote = connect(0, remoteUrl);
    const other = connect(0, remoteUrl, otherId);
    await Promise.all([local.expectBalls(1), remote.expectBalls(1), other.expectBalls(1)]);
    const model = fakeLlm();
    let release!: () => void;
    model.commentary.mockImplementationOnce(lines =>
      new Promise(resolve => { release = () => resolve({ text: lines[1] }); }));
    model.commentary.mockRejectedValueOnce(new Error("offline"));
    const simulator = createSimulatorRunner(pool, {
      matchId, publish, comment: createCommentaryPublisher(publisher, model)
    });
    const tick = simulator.tick();
    await Promise.all([local.expectBalls(1, 2), remote.expectBalls(1, 2)]);
    await expect.poll(() => model.commentary.mock.calls.length).toBe(1);
    expect((await tick).seq).toBe(2);
    await Promise.all([publish({ matchId, seq: 2 }), publish({ matchId, seq: 2 })]);
    await simulator.tick();
    const third = { type: "commentary", seq: 3, text: "Vikram Rao to Rohan Shah, 1 run." };
    for (const fan of [local, remote]) {
      await expect.poll(() => fan.messages.slice(2)).toMatchObject([
        { type: "ball", seq: 3, batter: "Rohan Shah", nonStriker: "Aarav Mehta" }, third
      ]);
    }
    release();
    const second = { type: "commentary", seq: 2, text: "No run as Rohan Shah faces Vikram Rao." };
    for (const fan of [local, remote]) {
      await expect.poll(() => fan.messages.slice(3)).toEqual([third, second]);
      expect(fan.messages[1]).not.toHaveProperty("commentary");
    }
    await publish({ matchId, seq: 2 });
    const resumed = connect(1, remoteUrl);
    await resumed.expectBalls(2, 3);
    await runner.tick();
    await resumed.expectBalls(2, 3, 4);
    expect(other.messages).toHaveLength(1);
    expect(model.commentary).toHaveBeenCalledTimes(2);
  });

  it("delivers only approved chat to the matching sockets on both servers and replays only balls", async () => {
    await expectSubscribers(2);
    await db.insert(balls).values([ball(1), ball(1, otherId)]);
    const local = connect();
    const remote = connect(0, remoteUrl);
    const other = connect(0, remoteUrl, otherId);
    await Promise.all([local.expectBalls(1), remote.expectBalls(1), other.expectBalls(1)]);
    const { body } = await request(server).post("/api/auth/signup")
      .send({ email: `${matchId}@example.org`, name: "Asha", password: "test-password" }).expect(201);
    const userId = body.user.id;
    const post = (text: string) => request(server).post(`/api/matches/${matchId}/chat`)
      .set("Authorization", `Bearer ${body.token}`).send({ text });
    try {
      llm.moderateChat.mockResolvedValueOnce({ decision: "block" });
      await post("Rejected").expect(422);
      await post("  Great catch!  ").expect(201, "");
      const [saved] = await db.select().from(chatMessages).where(eq(chatMessages.matchId, matchId));
      const frame = {
        type: "chat",
        message: {
          id: String(saved.id), userId, name: "Asha", text: "Great catch!", createdAt: saved.createdAt.toISOString()
        }
      };
      await expect.poll(() => local.messages.slice(1)).toEqual([frame]);
      await expect.poll(() => remote.messages.slice(1)).toEqual([frame]);
      const later = connect(0, remoteUrl);
      await later.expectBalls(1);
      await runner.tick();
      await Promise.all([local, remote].map(async fan => {
        await expect.poll(() => fan.messages.map(message => message.type)).toEqual(["ball", "chat", "ball"]);
        expect(fan.messages[2].seq).toBe(2);
      }));
      await later.expectBalls(1, 2);
      expect(other.messages).toHaveLength(1);
    } finally {
      await db.delete(users).where(eq(users.id, userId));
      await publisher.del("krikbuzz:chat:" + userId);
    }
  });

  it("delivers simulator and admin commits to both servers with one local read per live group", async () => {
    await expectSubscribers(2);
    await runner.tick();
    const local = connect();
    const a = connect(0, remoteUrl);
    const b = connect(0, remoteUrl);
    await Promise.all([local.expectBalls(1), a.expectBalls(1), b.expectBalls(1)]);
    await expectSubscribers(2);
    const reads = vi.spyOn(remoteStore, "after");
    const email = `${matchId}@example.org`;
    const { body } = await request(server).post("/api/auth/signup")
      .send({ email, name: "Admin", password: "test-password" }).expect(201);
    try {
      await db.update(users).set({ role: "admin" }).where(eq(users.email, email));
      await request(server).post(`/api/matches/${matchId}/simulate`)
        .set("Authorization", `Bearer ${body.token}`).expect(200);
      for (const fan of [local, a, b]) {
        await expect.poll(() => fan.messages.slice(1)).toMatchObject([
          { type: "ball", seq: 2, batter: "Aarav Mehta", nonStriker: "Rohan Shah", bowler: "Vikram Rao" },
          { type: "commentary", seq: 2, text: "Vikram Rao to Aarav Mehta, no run." }
        ]);
      }
      expect(reads).toHaveBeenCalledTimes(1);
      await runner.tick();
      for (const fan of [local, a, b]) {
        await expect.poll(() => fan.messages.slice(3)).toMatchObject([{ type: "ball", seq: 3 }]);
      }
      expect(a.messages).toEqual(local.messages);
    } finally {
      await db.delete(users).where(eq(users.email, email));
    }
  });

  it("uses SQL rows for skipped, duplicate and out-of-order notifications", async () => {
    await expectSubscribers(2);
    await runner.tick();
    const fan = connect(0, remoteUrl);
    await fan.expectBalls(1);
    await db.insert(balls).values([ball(2), ball(3)]);
    await publisher.publish(channel, "invalid");
    await publisher.publish(channel, JSON.stringify({ matchId, seq: 3, runsBat: 99 }));
    await fan.expectBalls(1, 2, 3);
    await publish({ matchId, seq: 3 });
    await publish({ matchId, seq: 2 });
    await runner.tick();
    await fan.expectBalls(1, 2, 3, 4);
    expect(fan.messages[2]).toMatchObject({ runsBat: 1 });
  });

  it("never advances a cursor past a missing SQL sequence", async () => {
    await expectSubscribers(2);
    await db.insert(balls).values([ball(1), ball(3)]);
    const fan = connect(0, remoteUrl);
    await fan.expectBalls(1);
    await db.insert(balls).values(ball(2));
    await publish({ matchId, seq: 2 });
    await fan.expectBalls(1, 2, 3);
  });

  it("catches up an open socket on resubscription without waiting for a later ball", async () => {
    await expectSubscribers(2);
    await runner.tick();
    const fan = connect(0, remoteUrl);
    await fan.expectBalls(1);
    await subscriber.close();
    await expectSubscribers(1);
    await runner.tick();
    await runner.tick();
    expect(fan.messages).toHaveLength(1);
    await subscriber.connect();
    await expectSubscribers(2);
    await fan.expectBalls(1, 2, 3);
    const message = { id: "1", userId: randomUUID(), name: "Asha", text: "Hi", createdAt: new Date().toISOString() };
    await publisher.publish("krikbuzz:chat", JSON.stringify({ matchId, message: { ...message, email: "private" } }));
    await expect.poll(() => fan.messages.slice(3)).toEqual([{ type: "chat", message }]);
    await runner.tick();
    await expect.poll(() => fan.messages.slice(4)).toMatchObject([{ type: "ball", seq: 4, matchId }]);
    await publisher.publish("krikbuzz:commentary", JSON.stringify({ matchId, seq: 4, text: "No run." }));
    await expect.poll(() => fan.messages.slice(5)).toEqual([{ type: "commentary", seq: 4, text: "No run." }]);
  });

  it("holds a fast live line until the corresponding SQL row reaches the socket", async () => {
    await expectSubscribers(2);
    await runner.tick();
    const fan = connect(0, remoteUrl);
    await fan.expectBalls(1);
    const read = remoteStore.after;
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    vi.spyOn(remoteStore, "after").mockImplementationOnce(async (...args) => {
      await gate;
      return read(...args);
    });
    try {
      await runner.tick();
      const line = { matchId, seq: 2, text: "No run." };
      await publisher.publish("krikbuzz:commentary", "invalid");
      await publisher.publish("krikbuzz:commentary", JSON.stringify({ ...line, seq: 1, text: " " }));
      await publisher.publish("krikbuzz:commentary", JSON.stringify({ ...line, private: true }));
      // A later frame on the same Redis subscription confirms processing through seq 2.
      await publisher.publish("krikbuzz:commentary", JSON.stringify({ matchId, seq: 1, text: "2 runs." }));
      await expect.poll(() => fan.messages.slice(1)).toEqual([{ type: "commentary", seq: 1, text: "2 runs." }]);
    } finally {
      release();
    }
    await expect.poll(() => fan.messages.slice(2)).toMatchObject([
      { type: "ball", seq: 2 }, { type: "commentary", seq: 2 }
    ]);
    expect(fan.messages[3]).toEqual({ type: "commentary", seq: 2, text: "No run." });
  });

  it("preserves notifications arriving between a replay snapshot and delivery", async () => {
    await expectSubscribers(2);
    await runner.tick();
    await runner.tick();
    const read = remoteStore.after;
    let release!: () => void;
    let captured!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const snapshot = new Promise<void>(resolve => { captured = resolve; });
    vi.spyOn(remoteStore, "after").mockImplementationOnce(async (...args) => {
      const rows = await read(...args);
      captured();
      await gate;
      return rows;
    });
    const fan = connect(0, remoteUrl);
    await snapshot;
    try {
      const live = connect(2, remoteUrl);
      await runner.tick();
      await runner.tick();
      await live.expectBalls(3, 4);
      expect(fan.messages).toEqual([]);
    } finally {
      release();
    }
    await fan.expectBalls(1, 2, 3, 4);
    await runner.tick();
    await fan.expectBalls(1, 2, 3, 4, 5);
  });
});

it("closes malformed subscriptions and unknown matches with policy violation", async () => {
  const match = `matchId=${matchId}`;
  for (const query of [
    "since=0", "matchId=&since=0", `matchId=missing-${matchId}&since=0`, `${match}&${match}&since=0`,
    match, ...["", "-1", "1.5", "1e2", "abc", "2147483648", "1&since=2", "0?1"].map(s => `${match}&since=${s}`)
  ]) {
    const socket = new WebSocket(`${url}?${query}`);
    const [code] = await once(socket, "close", { signal: AbortSignal.timeout(1000) });
    expect(code, query).toBe(1008);
  }
});

it("closes a failed replay with a server error and allows a fresh connection", async () => {
  await db.insert(balls).values(ball(1));
  vi.spyOn(store, "after").mockRejectedValueOnce(new Error("unavailable"));
  const fan = connect();
  const [code] = await once(fan.socket, "close");
  expect(code).toBe(1011);
  expect(fan.messages).toEqual([]);
  await connect().expectBalls(1);
});
