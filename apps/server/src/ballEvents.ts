import { createClient } from "redis";
import { chatChannel, parseChatEvent, type ChatEvent } from "./chatEvents.js";
import { commentaryChannel, parseCommentary, type CommentaryEvent } from "./commentary.js";

export type BallEvent = { matchId: string; seq: number };
export type PublishBall = (event: BallEvent) => Promise<void>;
type BallRedis = ReturnType<typeof createBallRedis>;
const defaultChannel = "krikbuzz:balls";

export function createBallRedis(url = process.env.KRIKBUZZ_REDIS_URL ?? "redis://127.0.0.1:63791") {
  const client = createClient({
    url,
    commandsQueueMaxLength: 1024,
    commandOptions: { timeout: 250, rejectInFlight: true }
  });
  client.on("error", error => console.warn("Ball Redis connection error:", error.message));
  // Serve replays and continue committing balls even if Redis is down at startup.
  void client.connect().catch(error => console.warn("Ball Redis connection stopped:", error.message));
  return client;
}

export function ballPublisher(client: BallRedis, channel = defaultChannel): PublishBall {
  return async event => {
    await client.publish(channel, JSON.stringify(event));
  };
}

export function subscribeToMatchEvents(
  subscriber: BallRedis,
  channel: string = defaultChannel,
  notify: (event: BallEvent) => void,
  notifyChat: (event: ChatEvent) => void,
  notifyCommentary: (event: CommentaryEvent) => void,
  recover: () => void
) {
  function receive(message: string) {
    let event: BallEvent;
    try {
      event = JSON.parse(message);
    } catch {
      return;
    }
    if (typeof event?.matchId === "string" && Number.isSafeInteger(event.seq) && event.seq > 0) {
      notify(event);
    }
  }

  function receiveChat(payload: string) {
    const event = parseChatEvent(payload);
    if (event) notifyChat(event);
  }

  function receiveCommentary(payload: string) {
    const event = parseCommentary(payload);
    if (event) notifyCommentary(event);
  }

  async function ready() {
    // node-redis restores acknowledged subscriptions before emitting ready.
    // Subscribe independently so live-only events cannot delay ball recovery.
    void subscriber.subscribe(chatChannel, receiveChat).catch(error => {
      if (subscriber.isOpen) console.warn("Chat subscription failed", error);
    });
    void subscriber.subscribe(commentaryChannel, receiveCommentary).catch(error => {
      if (subscriber.isOpen) console.warn("Commentary subscription failed", error);
    });
    try {
      await subscriber.subscribe(channel, receive);
      recover();
    } catch (error) {
      if (subscriber.isOpen) console.warn("Ball subscription failed", error);
    }
  }

  subscriber.on("ready", ready);
  if (subscriber.isReady) void ready();
  return () => {
    subscriber.off("ready", ready);
    subscriber.destroy();
  };
}
