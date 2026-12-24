import type { ChatEvent } from "../../server/src/chatEvents";
import type { Ball, Match } from "./match";

type LeaderboardEntry = { userId: string; name: string; points: number };
type ChatMessage = ChatEvent["message"];

export type MatchState = {
  connection: "loading" | "error" | "connecting" | "live" | "disconnected" | "reconnecting";
  balls: readonly Ball[];
  initialInnings?: number;
  leaderboard: "loading" | "error" | readonly LeaderboardEntry[];
  chat: readonly ChatMessage[];
};

async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error("Could not load match");
  return response.json();
}

function isChatMessage(message: ChatMessage) {
  return typeof message?.id === "string" && typeof message.userId === "string"
    && typeof message.name === "string" && typeof message.text === "string"
    && typeof message.createdAt === "string" && Number.isFinite(Date.parse(message.createdAt));
}

function validInnings(innings: number) {
  return Number.isSafeInteger(innings) && innings > 0;
}

function isDelivery(ball: Ball) {
  return ball?.matchId === "demo" && Number.isSafeInteger(ball.seq) && ball.seq > 0
    && validInnings(ball.innings) && Number.isInteger(ball.over) && Number.isInteger(ball.ballInOver)
    && Number.isInteger(ball.runsBat) && Number.isInteger(ball.extrasRuns)
    && ["none", "wide", "no_ball", "bye", "leg_bye"].includes(ball.extrasType)
    && (ball.wicketType === null || typeof ball.wicketType === "string")
    && typeof ball.isLegal === "boolean" && typeof ball.isWicket === "boolean"
    && typeof ball.bowler === "string" && typeof ball.batter === "string";
}

export function followDemo(publish: (state: MatchState) => void) {
  const controller = new AbortController();
  const { signal } = controller;
  let socket: WebSocket | undefined;
  let retry: ReturnType<typeof setTimeout>;
  let delay = 1000;
  let balls: Ball[] = [];
  let initialInnings: number | undefined;
  let connection: MatchState["connection"] = "loading";
  let leaderboard: MatchState["leaderboard"] = "loading";
  let chat: ChatMessage[] = [];
  const cursor = () => balls.at(-1)?.seq ?? 0;
  function update(status = connection) {
    connection = status;
    publish({ balls, initialInnings, connection, leaderboard, chat });
  }

  async function loadLeaderboard() {
    try {
      const entries = await get<LeaderboardEntry[]>("/api/matches/demo/leaderboard", signal);
      const valid = Array.isArray(entries) && entries.every(entry =>
        typeof entry?.userId === "string" && typeof entry.name === "string" && Number.isFinite(entry.points)
      );
      leaderboard = valid ? entries : "error";
    } catch {
      leaderboard = "error";
    }
    if (!signal.aborted) update();
  }

  function disconnect() {
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
    socket.close();
    socket = undefined;
  }

  function pause() {
    clearTimeout(retry);
    disconnect();
    update("disconnected");
  }

  function reconnect() {
    pause();
    retry = setTimeout(() => connect("reconnecting"), delay);
    delay = Math.min(delay * 2, 15000);
  }

  function connect(status: "connecting" | "reconnecting") {
    update(status);
    const url = new URL("/ws", location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    url.search = new URLSearchParams({ matchId: "demo", since: String(cursor()) }).toString();
    try {
      socket = new WebSocket(url);
    } catch {
      reconnect();
      return;
    }
    socket.onopen = () => update("live");
    socket.onerror = socket.onclose = reconnect;
    socket.onmessage = event => {
      let frame: (Ball & { type: "ball" }) | { type: "chat"; message: ChatMessage };
      try {
        frame = JSON.parse(event.data);
      } catch {
        reconnect();
        return;
      }
      if (frame?.type === "chat") {
        const { message } = frame;
        if (!isChatMessage(message) || chat.some(item => item.id === message.id)) return;
        chat = [...chat.slice(-99), message];
        update();
        return;
      }
      if (frame?.type !== "ball" || frame.matchId !== "demo") return;
      // The hub guarantees ordered replay. Recover gaps from the server,
      // never from a cursor advanced past an unseen delivery.
      if (!isDelivery(frame) || frame.seq > cursor() + 1) return reconnect();
      if (frame.seq <= cursor()) return;
      balls = [...balls, frame];
      initialInnings = undefined;
      delay = 1000;
      update("live");
    };
  }

  async function load() {
    update("loading");
    try {
      const history = await get<{ balls: Ball[] }>("/api/matches/demo/balls?since=0", signal);
      const matches = await get<Match[]>("/api/matches", signal);
      if (signal.aborted) return;
      const match = matches.find(row => row.id === "demo");
      if (!match || !validInnings(match.currentInnings)) throw new Error("Demo unavailable");
      const saved: Ball[] = [];
      for (const ball of history.balls) {
        if (!isDelivery(ball)) throw new Error("Invalid history");
        // Stop at the first hole. The hub can replay the rest from here.
        if (ball.seq > saved.length + 1) break;
        if (ball.seq > saved.length) saved.push(ball);
      }
      balls = saved;
      initialInnings = match.currentInnings;
      window.addEventListener("offline", pause, { signal });
      window.addEventListener("online", () => {
        if (socket) return;
        clearTimeout(retry);
        connect("reconnecting");
      }, { signal });
      connect("connecting");
      void loadLeaderboard();
    } catch {
      if (!signal.aborted) update("error");
    }
  }

  void load();
  return () => {
    controller.abort();
    clearTimeout(retry);
    disconnect();
  };
}
