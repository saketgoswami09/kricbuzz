import { ECDH } from "node:crypto";
import express from "express";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import * as webpush from "web-push";
import { jsonBody } from "./auth.js";
import { createBallStore } from "./ballStore.js";
import type { ChatServices } from "./chat.js";
import { countsAsWicket } from "./computeScore.js";
import { balls, wicketSubscriptions as subs } from "./schema.js";
import type { BallRow } from "./types.js";

type Delivery = BallRow & Pick<typeof balls.$inferSelect, "matchId" | "seq" | "over" | "ballInOver" | "batter" | "bowler">;
export type NotifyWicket = (ball: Delivery) => Promise<void>;

export function wicketPayload(ball: Delivery) {
  if (!countsAsWicket(ball)) return;
  const kind = ball.wicketType?.replaceAll("_", " ") ?? "out";
  return { matchId: ball.matchId, seq: ball.seq,
    body: `${ball.over}.${ball.ballInOver} · ${ball.bowler} to ${ball.batter} · ${kind}` };
}

// Never use an arbitrary user-supplied URL as an outbound destination.
function validSubscription(input: unknown): input is webpush.PushSubscription {
  const sub = input as Partial<webpush.PushSubscription> | null;
  if (typeof sub?.endpoint !== "string" || sub.endpoint.length > 2048 ||
    typeof sub.keys?.auth !== "string" || !/^[\w-]{22}$/.test(sub.keys.auth) ||
    typeof sub.keys.p256dh !== "string" || !/^[\w-]{87}$/.test(sub.keys.p256dh)) return false;
  try {
    const url = new URL(sub.endpoint);
    if (url.protocol !== "https:" || url.port || url.username || url.password || url.hash ||
        url.pathname === "/" || url.href !== sub.endpoint) return false;
    if (!["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"].includes(url.hostname)
      && !/^[a-z0-9-]+\.notify\.windows\.com$/.test(url.hostname)) return false;
    ECDH.convertKey(Buffer.from(sub.keys.p256dh, "base64url"), "prime256v1");
    return true;
  } catch {
    return false;
  }
}

export function createPush(pool: Pool, env: NodeJS.ProcessEnv, send = webpush.sendNotification) {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = env;
  if (!publicKey || !privateKey || !subject) return;
  const db = drizzle(pool);
  const vapidDetails = { publicKey, privateKey, subject };
  const notify: NotifyWicket = async ball => {
    const payload = wicketPayload(ball);
    if (!payload) return;
    const devices = await db.select().from(subs).where(eq(subs.matchId, ball.matchId));
    const body = JSON.stringify(payload);
    // Bound concurrent provider requests independently of the simulator tick.
    for (let i = 0; i < devices.length; i += 16) {
      await Promise.all(devices.slice(i, i + 16).map(async ({ endpoint, auth, p256dh }) => {
        try {
          await send({ endpoint, keys: { auth, p256dh } }, body,
            { vapidDetails, TTL: 60, urgency: "high", timeout: 5000 });
        } catch (error) {
          const status = (error as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) {
            await db.delete(subs).where(and(eq(subs.endpoint, endpoint), eq(subs.auth, auth)));
          } else console.warn("Wicket push failed", ball.seq, status);
        }
      }));
    }
  };
  return { publicKey, notify };
}

const countSignups = `
  local count = redis.call("INCR", KEYS[1])
  if count == 1 then redis.call("EXPIRE", KEYS[1], 60) end
  return count
`;

export function pushRouter(pool: Pool, push: ReturnType<typeof createPush>, redis?: ChatServices["redis"]) {
  const db = drizzle(pool);
  const store = createBallStore(db);
  const router = express.Router();
  const handle: express.RequestHandler<{ id: string }> = async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!push) return res.sendStatus(503);
    const matchId = req.params.id;
    if (!await store.matchExists(matchId)) return res.sendStatus(404);
    if (req.method === "GET") return res.json({ publicKey: push.publicKey });
    if (!validSubscription(req.body)) return res.sendStatus(400);
    const { endpoint, keys: { auth, p256dh } } = req.body;
    const device = and(eq(subs.matchId, matchId), eq(subs.endpoint, endpoint),
      eq(subs.auth, auth), eq(subs.p256dh, p256dh));
    if (req.method === "POST") {
      if (redis) {
        // Railway terminates HTTPS at its public edge. Ignore client-supplied hops.
        const edge = process.env.RAILWAY_ENVIRONMENT_ID && req.get("x-forwarded-for")?.split(",").at(-1)?.trim();
        try {
          const count = await redis.eval(countSignups, {
            keys: ["krikbuzz:push:" + (edge || req.ip)], arguments: []
          });
          if (Number(count) > 30) return res.sendStatus(429);
        } catch {
          return res.sendStatus(503);
        }
      }
      const added = await db.insert(subs).values({ matchId, endpoint, auth, p256dh })
        .onConflictDoNothing().returning({ id: subs.matchId });
      if (!added.length && !(await db.select().from(subs).where(device)).length) return res.sendStatus(409);
    } else if (req.method === "DELETE") {
      await db.delete(subs).where(device);
    } else return res.sendStatus(405);
    return res.sendStatus(204);
  };
  router.all("/:id/push", jsonBody, handle);
  return router;
}
