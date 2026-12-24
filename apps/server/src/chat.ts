import { randomUUID } from "node:crypto";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import express from "express";
import type { RequestHandler } from "express";
import type { createClient } from "redis";
import { jsonBody, requireAuth } from "./auth.js";
import { createBallStore } from "./ballStore.js";
import { chatChannel, type ChatEvent } from "./chatEvents.js";
import type { LlmClient } from "./llm.js";
import { chatMessages } from "./schema.js";

export interface ChatServices {
  redis: Pick<ReturnType<typeof createClient>, "eval" | "publish">;
  llm?: LlmClient;
}

const abuseWords = /\b(?:idiot|moron|stupid|asshole|bastard|bitch|fuck|fucker|fucking|shit|cunt|dickhead|retard)\b/i;

async function approveChat(text: string, llm?: LlmClient) {
  // A model response cannot override a local match.
  if (abuseWords.test(text.normalize("NFKC"))) return false;
  if (!llm) return true;
  try {
    return (await llm.moderateChat(text)).decision !== "block";
  } catch {
    return true;
  }
}

// Use Redis time and a unique member per attempt, even for simultaneous requests.
const reserveSlot = `
  local time = redis.call("TIME")
  local now = time[1] * 1000 + math.floor(time[2] / 1000)
  redis.call("ZREMRANGEBYSCORE", KEYS[1], "-inf", now - 10000)
  if redis.call("ZCARD", KEYS[1]) >= 5 then return 0 end
  redis.call("ZADD", KEYS[1], now, ARGV[1])
  redis.call("PEXPIRE", KEYS[1], 10000)
  return 1
`;

function parseText(body: unknown) {
  if (!body || typeof body !== "object" || Object.keys(body).length !== 1 ||
      !("text" in body) || typeof body.text !== "string") return;
  const text = body.text.trim();
  if (!text || [...text].length > 500 || /[\0\uD800-\uDFFF]/u.test(text)) return;
  return text;
}

export function chatRouter(db: NodePgDatabase, services?: ChatServices) {
  const router = express.Router();
  const store = createBallStore(db);

  const submit: RequestHandler<{ id: string }> = async (req, res) => {
    const text = parseText(req.body);
    if (!text) {
      res.status(400).json({ error: "Invalid chat text" });
      return;
    }

    const matchId = req.params.id;
    const { id: userId, name } = res.locals.user;
    if (!await store.matchExists(matchId)) {
      res.status(404).json({ error: "Match not found" });
      return;
    }

    if (!services) {
      res.status(503).json({ error: "Chat unavailable" });
      return;
    }

    try {
      const slot = await services.redis.eval(reserveSlot, {
        keys: ["krikbuzz:chat:" + userId],
        arguments: [randomUUID()]
      });
      if (slot === 0) {
        res.status(429).json({ error: "Chat rate limit exceeded" });
        return;
      }
      if (slot !== 1) throw new Error("Invalid rate limit result");
    } catch {
      res.status(503).json({ error: "Chat unavailable" });
      return;
    }

    if (!await approveChat(text, services.llm)) {
      res.status(422).json({ error: "Chat text rejected" });
      return;
    }

    // This standalone statement commits before the insert promise resolves.
    const [saved] = await db.insert(chatMessages).values({ matchId, userId, text }).returning({
      id: chatMessages.id, createdAt: chatMessages.createdAt
    });
    const event: ChatEvent = {
      matchId,
      message: { id: String(saved.id), userId, name, text, createdAt: saved.createdAt.toISOString() }
    };
    try {
      await services.redis.publish(chatChannel, JSON.stringify(event));
    } catch {
      // A retry would create a second message after the successful insert.
      console.warn("Chat committed but notification failed");
    }
    res.status(201).end();
  };

  router.post("/:id/chat", requireAuth(db, "fan"), jsonBody, submit);
  return router;
}
