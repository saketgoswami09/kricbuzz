import type { Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { parseSince, type createBallStore } from "./ballStore.js";

const pollMs = 200;
const batchSize = 256;

type Subscription = { socket: WebSocket; matchId: string; since: number };

export function attachBallHub(server: Server, store: ReturnType<typeof createBallStore>) {
  const hub = new WebSocketServer({ server, path: "/ws" });
  const waiting = new Set<Subscription>();

  // The simulator commits in a separate process. Replay and live reads use
  // the same exclusive cursor, so commits during a read appear in the next one.
  async function deliver(group: Subscription[]) {
    const { matchId, since } = group[0];
    try {
      const rows = await store.after(matchId, since, batchSize);
      const frames = rows.map(row => JSON.stringify({ type: "ball", ...row }));
      const nextPage: Subscription[] = [];
      for (const fan of group) {
        if (fan.socket.readyState !== WebSocket.OPEN) continue;
        for (const frame of frames) fan.socket.send(frame);
        fan.since = rows.at(-1)?.seq ?? since;
        if (rows.length === batchSize && fan.socket.bufferedAmount === 0) nextPage.push(fan);
        else waiting.add(fan);
      }
      if (nextPage.length) void deliver(nextPage);
    } catch {
      for (const { socket } of group) socket.close(1011, "Ball stream unavailable");
    }
  }

  // Only idle subscriptions are eligible. Fans at the same cursor share one
  // query, while a slow replay cannot hold up fans already following live.
  const timer = setInterval(() => {
    const groups = new Map<string, Subscription[]>();
    for (const fan of waiting) {
      // Keep the backlog in PostgreSQL until the previous writes drain.
      if (fan.socket.bufferedAmount > 0) continue;
      waiting.delete(fan);
      const key = `${fan.since}:${fan.matchId}`;
      const group = groups.get(key);
      if (group) group.push(fan);
      else groups.set(key, [fan]);
    }
    for (const group of groups.values()) void deliver(group);
  }, pollMs);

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
      const fan = { socket, matchId, since };
      socket.once("close", () => waiting.delete(fan));
      void deliver([fan]);
    } catch {
      socket.close(1011, "Ball stream unavailable");
    }
  });

  return () => {
    clearInterval(timer);
    for (const socket of hub.clients) socket.terminate();
    hub.close();
  };
}
