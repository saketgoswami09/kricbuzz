import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { Pool } from "pg";
import * as webpush from "web-push";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createSimulatorRunner } from "../src/simulatorRunner.js";
import { createPush, wicketPayload } from "../src/push.js";

const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL ??
  "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz" });
const id = randomUUID();
const route = "/api/matches/" + id + "/push";
const keys = webpush.generateVAPIDKeys();
const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/" + id,
  keys: { auth: randomBytes(16).toString("base64url"), p256dh: webpush.generateVAPIDKeys().publicKey } };
const send = vi.fn().mockResolvedValue({});
const push = createPush(pool, { VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey,
  VAPID_SUBJECT: "mailto:test@example.test" }, send)!;
const api = request(createApp(pool, undefined, { push }));
const ball = { matchId: id, seq: 3, over: 2, ballInOver: 4, batter: "A", bowler: "B", runsBat: 0,
  extrasRuns: 0, isWicket: true, wicketType: "caught", isLegal: true, extrasType: "none" } as const;

beforeAll(async () => {
  await pool.query("insert into matches(id,status,current_innings) values ($1,'live',1)", [id]);
});
afterAll(async () => {
  await pool.query("delete from balls where match_id=$1", [id]);
  await pool.query("delete from matches where id=$1", [id]);
  await pool.end();
});

it("matches legal wickets, including run outs on no-balls", () => {
  const illegal = { ...ball, isLegal: false, extrasType: "no_ball" } as const;
  expect(wicketPayload(illegal)).toBeUndefined();
  expect(wicketPayload({ ...ball, freeHit: true })).toBeUndefined();
  expect(wicketPayload({ ...illegal, extrasType: "wide", wicketType: "hit_wicket" })).toBeUndefined();
  expect(wicketPayload({ ...illegal, wicketType: "run_out" })).toMatchObject({ matchId: id, seq: 3 });
});
it("exposes only the public key and rejects unsafe endpoints and malformed keys", async () => {
  await api.get(route).expect(200, { publicKey: keys.publicKey });
  await api.get(route.replace(id, randomUUID())).expect(404);
  for (const endpoint of ["http://fcm.googleapis.com/a", "https://localhost/a",
    "https://fcm.googleapis.com.evil.test/a", "https://fcm.googleapis.com:8080/a",
    "https://fcm.googleapis.com@127.0.0.1/a"]) {
    await api.post(route).send({ ...sub, endpoint }).expect(400);
  }
  await api.post(route).send({ ...sub, keys: {} }).expect(400);
  await request(createApp(pool)).get(route).expect(503);
});
it("deduplicates per match, supports removal and prunes expired subscriptions", async () => {
  await api.post(route).send(sub).expect(204);
  await api.post(route).send(sub).expect(204);
  await push.notify({ ...ball, matchId: randomUUID() });
  await push.notify({ ...ball, isWicket: false });
  expect(send).not.toHaveBeenCalled();
  await push.notify(ball);
  expect(send).toHaveBeenCalledTimes(1);
  expect(JSON.parse(send.mock.calls[0][1])).toMatchObject({ matchId: id, seq: 3 });
  await api.delete(route).send(sub).expect(204);
  await push.notify(ball);
  expect(send).toHaveBeenCalledTimes(1);
  await api.post(route).send(sub).expect(204);
  send.mockRejectedValueOnce({ statusCode: 410 });
  await push.notify(ball);
  await push.notify(ball);
  expect(send).toHaveBeenCalledTimes(2);
});
it("limits subscription writes without preventing opt-out", async () => {
  const redis = { eval: vi.fn().mockResolvedValue(31), publish: vi.fn() };
  const limited = request(createApp(pool, undefined, { push, redis }));
  await limited.post(route).send(sub).expect(429);
  await limited.delete(route).send(sub).expect(204);
  expect(redis.eval).toHaveBeenCalledTimes(1);
});
it("only schedules committed wickets, without waiting for delivery", async () => {
  const notify = vi.fn(async () => new Promise<void>(() => {}));
  const publish = vi.fn(async () => {});
  const runner = createSimulatorRunner(pool, { matchId: id, notify, publish });
  for (let i = 0; i < 120; i++) {
    const tick = await runner.tick();
    if (!tick.ball.isWicket) continue;
    await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ matchId: id, seq: tick.seq }));
    expect(publish.mock.invocationCallOrder.at(-1)).toBeLessThan(notify.mock.invocationCallOrder[0]);
    await runner.tick();
    return;
  }
  throw new Error("Expected a wicket");
});
