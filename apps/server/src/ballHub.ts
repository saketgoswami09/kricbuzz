import type { Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { subscribeToMatchEvents, type BallEvent, type createBallRedis } from "./ballEvents.js";
import { parseSince, type createBallStore } from "./ballStore.js";
import type { ChatEvent } from "./chatEvents.js";
import type { CommentaryEvent } from "./commentary.js";

const batchSize = 256;

type Subscription = {
  socket: WebSocket;
  since: number;
  reading: boolean;
  pending: number;
  earlyLines: Map<number, string>;
};
type HubOptions = {
  subscriber: ReturnType<typeof createBallRedis>;
  channel?: string;
  recoveryMs?: number;
};

export function attachBallHub(server: Server, store: ReturnType<typeof createBallStore>, options: HubOptions) {
  const hub = new WebSocketServer({ server, path: "/ws" });
  const matches = new Map<string, Set<Subscription>>();

  // A socket belongs to at most one read. Remember hints received during that
  // snapshot so an older replay never races a live send or loses the handoff.
  async function deliver(matchId: string, group: Subscription[]) {
    const since = group[0].since;
    for (const fan of group) {
      fan.reading = true;
      fan.pending = 0;
    }
    try {
      const rows = await store.after(matchId, since, batchSize);
      const frames: string[] = [];
      for (const row of rows) {
        if (row.seq !== since + frames.length + 1) break;
        frames.push(JSON.stringify({ type: "ball", ...row }));
      }
      const nextPage: Subscription[] = [];
      for (const fan of group) {
        if (fan.socket.readyState !== WebSocket.OPEN) continue;
        for (const frame of frames) fan.socket.send(frame);
        fan.since = since + frames.length;
        for (const [seq, line] of fan.earlyLines) {
          if (seq > fan.since) continue;
          fan.earlyLines.delete(seq);
          fan.socket.send(line);
        }
        fan.reading = false;
        if ((frames.length === batchSize || fan.pending > fan.since) && fan.socket.bufferedAmount === 0) {
          nextPage.push(fan);
        }
      }
      if (nextPage.length) void deliver(matchId, nextPage);
    } catch {
      for (const { socket } of group) socket.close(1011, "Ball stream unavailable");
    }
  }

  function notify({ matchId, seq }: BallEvent) {
    const fans = matches.get(matchId);
    if (!fans) return;
    const groups = new Map<number, Subscription[]>();
    for (const fan of fans) {
      if (seq <= fan.since || fan.socket.readyState !== WebSocket.OPEN) continue;
      if (fan.reading) {
        fan.pending = Math.max(fan.pending, seq);
        continue;
      }
      // Leave the backlog in SQL. The shared recovery check retries after drain.
      if (fan.socket.bufferedAmount > 0) continue;
      const group = groups.get(fan.since);
      if (group) group.push(fan);
      else groups.set(fan.since, [fan]);
    }
    for (const group of groups.values()) void deliver(matchId, group);
  }

  function notifyChat({ matchId, message }: ChatEvent) {
    const fans = matches.get(matchId);
    if (!fans) return;
    const frame = JSON.stringify({ type: "chat", message });
    for (const { socket } of fans) {
      if (socket.readyState === WebSocket.OPEN) socket.send(frame);
    }
  }

  function notifyCommentary({ matchId, seq, text }: CommentaryEvent) {
    const fans = matches.get(matchId);
    if (!fans) return;
    const frame = JSON.stringify({ type: "commentary", seq, text });
    for (const fan of fans) {
      if (fan.socket.readyState !== WebSocket.OPEN) continue;
      // A fast fallback can beat the SQL read. Bound the wait list for slow fans.
      if (seq <= fan.since) fan.socket.send(frame);
      else if (fan.earlyLines.size < 32) fan.earlyLines.set(seq, frame);
    }
  }

  // Pub/sub is lossy, including a crash between COMMIT and PUBLISH with no
  // later notification. Check only match heads, never poll each socket's cursor.
  let checking = false;
  async function recover() {
    if (checking || !matches.size) return;
    checking = true;
    try {
      for (const head of await store.heads([...matches.keys()])) notify(head);
    } catch {
      for (const socket of hub.clients) socket.close(1011, "Ball stream unavailable");
    } finally {
      checking = false;
    }
  }
  const unsubscribe = subscribeToMatchEvents(
    options.subscriber, options.channel, notify, notifyChat, notifyCommentary, recover
  );
  const timer = setInterval(recover, options.recoveryMs ?? 400);

  hub.on("connection", async (socket, request) => {
    socket.on("error", () => socket.terminate());
    const params = new URL(request.url ?? "/", "http://localhost").searchParams;
    const ids = params.getAll("matchId");
    const cursors = params.getAll("since");
    const matchId = ids[0];
    const since = parseSince(cursors[0]);
    if (ids.length !== 1 || !matchId.trim() || matchId.includes("\0") ||
        cursors.length !== 1 || since === undefined) {
      socket.close(1008, "Invalid subscription");
      return;
    }
    try {
      if (!await store.matchExists(matchId)) {
        socket.close(1008, "Invalid subscription");
        return;
      }
      if (socket.readyState !== WebSocket.OPEN) return;
      const fan: Subscription = { socket, since, reading: false, pending: 0, earlyLines: new Map() };
      const fans = matches.get(matchId) ?? new Set<Subscription>();
      matches.set(matchId, fans);
      fans.add(fan);
      socket.once("close", () => {
        fans.delete(fan);
        if (!fans.size) matches.delete(matchId);
      });
      void deliver(matchId, [fan]);
    } catch {
      socket.close(1011, "Ball stream unavailable");
    }
  });

  return () => {
    clearInterval(timer);
    unsubscribe();
    for (const socket of hub.clients) socket.terminate();
    hub.close();
  };
}
