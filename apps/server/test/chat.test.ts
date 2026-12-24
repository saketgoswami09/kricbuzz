import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { createClient } from "redis";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { chatMessages, matches, sessions, users } from "../src/schema.js";

const pool = new Pool({
  connectionString: process.env.TEST_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz"
});
const db = drizzle(pool);
const url = process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:63791";
const redis = createClient({ url });
const remote = createClient({ url });
const moderate = vi.fn(async (_text: string) => true);
const app = createApp(pool, undefined, { redis, moderate });
const other = createApp(pool, undefined, { redis: remote, moderate });
let matchId: string;
let userId: string;
let bearer: string;

beforeAll(async () => {
  await Promise.all([redis.connect(), remote.connect()]);
});

beforeEach(async () => {
  moderate.mockReset();
  matchId = "chat-" + randomUUID();
  await db.insert(matches).values({ id: matchId, status: "live", currentInnings: 1 });
  const { body } = await request(app).post("/api/auth/signup").send({
    email: randomUUID() + "@example.org", password: "test password", name: "Asha"
  }).expect(201);
  userId = body.user.id;
  bearer = "Bearer " + body.token;
});

afterEach(async () => {
  await db.delete(matches).where(eq(matches.id, matchId));
  await db.delete(users).where(eq(users.id, userId));
  await redis.del("krikbuzz:chat:" + userId);
});

afterAll(async () => {
  redis.destroy();
  remote.destroy();
  await pool.end();
});

function post(server = app, id = matchId) {
  return request(server).post(`/api/matches/${id}/chat`).set("Authorization", bearer);
}

function saved() {
  return db.select().from(chatMessages).where(eq(chatMessages.matchId, matchId));
}

it("publishes only after the row is visible to an independent PostgreSQL query", async () => {
  const send = redis.publish.bind(redis);
  const publish = vi.spyOn(redis, "publish");
  let visible: Awaited<ReturnType<typeof saved>> = [];
  publish.mockImplementation(async (channel, message) => {
    visible = await saved();
    return send(channel, message);
  });
  try {
    await post().send({ text: "Hi" }).expect(201, "");
    expect(publish).toHaveBeenCalledTimes(1);
    expect(visible).toEqual(await saved());
    expect(visible).toHaveLength(1);
  } finally {
    publish.mockRestore();
  }
});

it("keeps the empty 201 response and one committed row if publication fails", async () => {
  const publish = vi.spyOn(redis, "publish").mockRejectedValueOnce(new Error("Disconnected"));
  try {
    await post().send({ text: "Saved" }).expect(201, "");
    expect(publish).toHaveBeenCalledTimes(1);
    expect(await saved()).toHaveLength(1);
  } finally {
    publish.mockRestore();
  }
});

it("never publishes rejected text or an insert that fails its foreign key check", async () => {
  const publish = vi.spyOn(redis, "publish");
  try {
    moderate.mockResolvedValueOnce(false);
    await post().send({ text: "Rejected" }).expect(422);
    moderate.mockImplementationOnce(async () => {
      await db.delete(matches).where(eq(matches.id, matchId));
      return true;
    });
    await post().send({ text: "Missing match" }).expect(500);
    expect(publish).not.toHaveBeenCalled();
    expect(await saved()).toEqual([]);
  } finally {
    publish.mockRestore();
  }
});

it("requires a current fan session before processing chat", async () => {
  await request(app).post(`/api/matches/${matchId}/chat`).send({ text: "Hi" }).expect(401);
  await post().set("Authorization", "Bearer " + "0".repeat(64)).send({ text: "Hi" }).expect(401);
  await db.update(users).set({ role: "admin" }).where(eq(users.id, userId));
  await post().send({ text: "Hi" }).expect(403);
  await db.update(sessions).set({ expiresAt: new Date(0) }).where(eq(sessions.userId, userId));
  await post().send({ text: "Hi" }).expect(401);
  expect(moderate).not.toHaveBeenCalled();
  expect(await saved()).toEqual([]);
});

it("moderates and stores the same trimmed text with server identities and timestamp", async () => {
  await post().send({ text: "  Great catch!  " }).expect(201);
  expect(moderate).toHaveBeenCalledWith("Great catch!");
  expect(await saved()).toEqual([expect.objectContaining({
    matchId, userId, text: "Great catch!", createdAt: expect.any(Date)
  })]);
  await post(app, "missing-" + matchId).send({ text: "Hi" }).expect(404);
});

it("rejects malformed and oversized bodies before moderation", async () => {
  await post().type("json").send('{"text":').expect(400);
  for (const body of [{}, { text: 1 }, { text: ["Hi"] }, { text: "  " }, { text: "a\0b" },
    { text: "x".repeat(501) }, { text: "Hi", userId: randomUUID() }]) {
    await post().send(body).expect(400);
  }
  await post().send({ text: "x".repeat(9000) }).expect(413);
  expect(moderate).not.toHaveBeenCalled();
  expect(await saved()).toEqual([]);
});

it("returns 422 for rejected text and fails closed on missing or failed moderation", async () => {
  moderate.mockResolvedValueOnce(false);
  await post().send({ text: "Rejected" }).expect(422);
  moderate.mockRejectedValueOnce(new Error("Unavailable"));
  await post().send({ text: "Hi" }).expect(503);
  await post(createApp(pool, undefined, { redis })).send({ text: "Hi" }).expect(503);
  expect(await saved()).toEqual([]);
});

it("fails closed before moderation when Redis cannot reserve a slot", async () => {
  const unavailable = createApp(pool, undefined, {
    redis: { eval: async () => { throw new Error("Redis unavailable"); }, publish: vi.fn() },
    moderate
  });
  await post(unavailable).send({ text: "Hi" }).expect(503);
  expect(moderate).not.toHaveBeenCalled();
  expect(await saved()).toEqual([]);
});

it("accepts 500 Unicode characters and rejects unpaired surrogates", async () => {
  const text = "🏏".repeat(500);
  await post().send({ text: text + "!" }).expect(400);
  await post().send({ text: "\uD800" }).expect(400);
  await post().send({ text }).expect(201);
  expect((await saved()).map(row => row.text)).toEqual([text]);
});

it("shares five slots across instances and matches, rejecting the sixth within ten seconds", async () => {
  const second = "chat-" + randomUUID();
  await db.insert(matches).values({ id: second, status: "live", currentInnings: 1 });
  try {
    await Promise.all(Array.from({ length: 5 }, (_, index) =>
      post(index % 2 ? other : app).send({ text: "Hi" }).expect(201)
    ));
    await post(other, second).send({ text: "Sixth" }).expect(429);
    expect(moderate).toHaveBeenCalledTimes(5);
    expect(await saved()).toHaveLength(5);
    expect(await db.select().from(chatMessages).where(eq(chatMessages.matchId, second))).toEqual([]);
  } finally {
    await db.delete(matches).where(eq(matches.id, second));
  }
});

it("atomically limits simultaneous requests and discards expired slots without sleeping", async () => {
  const key = "krikbuzz:chat:" + userId;
  await redis.zAdd(key, Array.from({ length: 5 }, (_, index) => ({ score: 0, value: String(index) })));
  const responses = await Promise.all(Array.from({ length: 10 }, (_, index) =>
    post(index % 2 ? other : app).send({ text: "Hi" })
  ));
  expect(responses.map(response => response.status).sort()).toEqual([
    201, 201, 201, 201, 201, 429, 429, 429, 429, 429
  ]);
  expect(await saved()).toHaveLength(5);
  expect(await redis.pTTL(key)).toBeGreaterThan(0);
});
