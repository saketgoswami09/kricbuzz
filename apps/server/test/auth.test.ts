import { createHash, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import request from "supertest";
import { afterAll, afterEach, beforeEach, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { balls, matches, sessions, users } from "../src/schema.js";
import { createSimulatorRunner } from "../src/simulatorRunner.js";

const pool = new Pool({
  connectionString: process.env.TEST_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz"
});
const db = drizzle(pool);
const app = createApp(pool);
const password = "a long test passphrase ";
const signup = "/api/auth/signup";
const login = "/api/auth/login";
let email: string;
let matchId: string;
let simulate: string;

beforeEach(async () => {
  email = `${randomUUID()}@example.org`;
  matchId = `auth-${randomUUID()}`;
  simulate = `/api/matches/${matchId}/simulate`;
  await db.insert(matches).values({ id: matchId, currentInnings: 1, status: "live" });
});

afterEach(async () => {
  await db.delete(balls).where(eq(balls.matchId, matchId));
  await db.delete(matches).where(eq(matches.id, matchId));
  await db.delete(users).where(eq(users.email, email));
});

afterAll(async () => pool.end());

function register() {
  return request(app).post(signup).send({
    email: ` ${email.toUpperCase()} `, password, name: " Asha ", role: "admin"
  }).expect(201);
}

it("persists a fan, protects credentials and issues fresh sessions across app instances", async () => {
  const created = await register();
  expect(created.headers["cache-control"]).toBe("no-store");
  const user = { id: expect.any(String), name: "Asha", email, role: "fan" };
  expect(created.body).toEqual({ token: expect.any(String), user });
  const [stored] = await db.select().from(users).where(eq(users.email, email));
  expect(stored.id).toBe(created.body.user.id);
  expect(stored.role).toBe("fan");
  expect(stored.passwordHash).toBeTruthy();
  expect(stored.passwordHash).not.toContain(password);
  const [session] = await db.select().from(sessions).where(eq(sessions.userId, stored.id));
  expect(session.tokenHash).toBe(createHash("sha256").update(created.body.token).digest("hex"));

  const restarted = createApp(pool);
  const loggedIn = await request(restarted).post(login)
    .send({ email: email.toUpperCase(), password, role: "admin" }).expect(200);
  expect(loggedIn.headers["cache-control"]).toBe("no-store");
  expect(loggedIn.body).toEqual({ token: expect.any(String), user: created.body.user });
  expect(loggedIn.body.token).not.toBe(created.body.token);
  for (const token of [created.body.token, loggedIn.body.token]) {
    await request(restarted).post(simulate).set("Authorization", `Bearer ${token}`)
      .send({ role: "admin" }).expect(403);
  }
  expect(await db.select().from(balls).where(eq(balls.matchId, matchId))).toEqual([]);
});

it("rejects a duplicate normalized email even on concurrent signup", async () => {
  const responses = await Promise.all([email, ` ${email.toUpperCase()} `].map(address =>
    request(app).post(signup).send({ email: address, password, name: "Asha" })
  ));
  expect(responses.map(r => r.status).sort()).toEqual([201, 409]);
  expect(await db.select().from(users).where(eq(users.email, email))).toHaveLength(1);
});

it("gives the same error for an unknown email and a wrong password", async () => {
  await register();
  const wrong = await request(app).post(login).send({ email, password: password.trim() }).expect(401);
  const missing = await request(app).post(login).send({ email: "other-" + email, password }).expect(401);
  expect(wrong.body).toEqual(missing.body);
  expect(wrong.body).toEqual({ error: expect.any(String) });
});

it("rejects malformed JSON, missing fields, invalid types and oversized inputs", async () => {
  for (const path of [signup, login]) {
    const malformed = await request(app).post(path).type("json").send(`{"password":"${password}"`).expect(400);
    expect(malformed.text).not.toContain(password);
    await request(app).post(path).expect(400);
    await request(app).post(path).send({ email, name: "Asha" }).expect(400);
    await request(app).post(path).send({ password, name: "Asha" }).expect(400);
    for (const fields of [
      { email: "invalid" }, { email: ["a@b.co"] }, { email: "a@b.\u0000org" },
      { email: "bad..local@example.org" }, { email: "a@-bad.org" },
      { password: 123 }, { password: "" }, { password: "x".repeat(257) }
    ]) {
      await request(app).post(path).send({ name: "Asha", email, password, ...fields }).expect(400);
    }
    await request(app).post(path).send({ password: "a".repeat(20000) }).expect(413);
  }
  for (const fields of [{}, { name: "  " }, { name: 1 }, { name: "Asha", password: "short" }]) {
    await request(app).post(signup).send({ email, password, ...fields }).expect(400);
  }
});

it("requires a valid, unexpired Bearer token before checking the requested match", async () => {
  const { body: { token, user } } = await register();
  await request(app).post(simulate).send({ token }).expect(401);
  for (const header of [`Basic ${token}`, `Bearer ${token} extra`, "Bearer bad", "Bearer " + "0".repeat(64)]) {
    await request(app).post(simulate).set("Authorization", header).expect(401);
  }
  await db.update(sessions).set({ expiresAt: new Date(0) }).where(eq(sessions.userId, user.id));
  await request(app).post(simulate).set("Authorization", `Bearer ${token}`).expect(401);
  expect(await db.select().from(balls).where(eq(balls.matchId, matchId))).toEqual([]);
});

it("lets an admin tick once alongside the live runner and checks the current role on each request", async () => {
  const { body: { token, user } } = await register();
  await db.transaction(async tx => {
    await tx.update(users).set({ role: "admin" }).where(eq(users.id, user.id));
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
  });
  await request(app).post(simulate).set("Authorization", `Bearer ${token}`).expect(401);
  const { body } = await request(app).post(login).send({ email, password }).expect(200);
  expect(body.user).toEqual({ ...user, role: "admin" });
  const header = `Bearer ${body.token}`;
  await request(app).post(`/api/matches/missing-${matchId}/simulate`).set("Authorization", header).expect(404);

  const runner = createSimulatorRunner(pool, { matchId });
  await runner.tick();
  const [response, concurrent] = await Promise.all([
    request(app).post(simulate).set("Authorization", header).expect(200),
    runner.tick()
  ]);
  expect([response.body.seq, concurrent.seq].sort()).toEqual([2, 3]);
  await runner.tick();
  await db.update(users).set({ role: "fan" }).where(eq(users.id, user.id));
  await request(app).post(simulate).set("Authorization", header).expect(403);
  const replay = await request(app).get(`/api/matches/${matchId}/balls?since=0`).expect(200);
  expect(replay.body.balls.map((ball: { seq: number }) => ball.seq)).toEqual([1, 2, 3, 4]);
});
