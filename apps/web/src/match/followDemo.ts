import type { ChatEvent } from "../../../server/src/chatEvents";
import type { CommentaryEvent } from "../../../server/src/commentary";
import { matchId, matchPath, type Ball, type Match } from "./match";

type LeaderboardEntry = { userId: string; name: string; points: number };
type ChatMessage = ChatEvent["message"];
type MatchFrame =
  | (Ball & { type: "ball" })
  | { type: "chat"; message: ChatMessage }
  | ({ type: "commentary" } & Pick<CommentaryEvent, "seq" | "text">);

export type MatchState = {
  matches?: readonly string[];
  connection: "replaying" | "loading" | "error" | "connecting" | "live" | "disconnected" | "reconnecting";
  balls: readonly Ball[];
  commentary?: ReadonlyMap<number, string>;
  initialInnings?: number;
  match?: Match;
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
  return ball?.matchId === matchId && Number.isSafeInteger(ball.seq) && ball.seq > 0
    && validInnings(ball.innings) && Number.isInteger(ball.over) && Number.isInteger(ball.ballInOver)
    && Number.isInteger(ball.runsBat) && Number.isInteger(ball.extrasRuns)
    && ["none", "wide", "no_ball", "bye", "leg_bye"].includes(ball.extrasType)
    && (ball.wicketType === null || typeof ball.wicketType === "string")
    && typeof ball.isLegal === "boolean" && typeof ball.isWicket === "boolean"
    && (ball.freeHit === undefined || typeof ball.freeHit === "boolean")
    && (ball.nonStriker == null || typeof ball.nonStriker === "string")
    && typeof ball.bowler === "string" && typeof ball.batter === "string";
}

export function followDemo(publish: (state: MatchState) => void) {
  const controller = new AbortController();
  const { signal } = controller;
  let socket: WebSocket | undefined;
  let retry: ReturnType<typeof setTimeout>;
  let delay = 1000;
  let matchIds: string[] = [];
  let balls: Ball[] = [];
  let commentary = new Map<number, string>();
  let historyEnd = 0;
  let initialInnings: number | undefined;
  let match: Match | undefined;
  let connection: MatchState["connection"] = "loading";
  let leaderboard: MatchState["leaderboard"] = "loading";
  let leaderboardVersion = 0;
  let leaderboardPending = false;
  const legalByOver = new Map<string, number>();
  let chat: ChatMessage[] = [];
  const cursor = () => balls.at(-1)?.seq ?? 0;
  function update(status = connection) {
    connection = status;
    publish({ matches: matchIds, match, balls, commentary, initialInnings, connection, leaderboard, chat });
  }

  function refreshLeaderboard() {
    if (signal.aborted) return;
    leaderboardVersion++;
    if (!leaderboardPending) void loadLeaderboard();
  }

  async function loadLeaderboard() {
    leaderboardPending = true;
    const version = leaderboardVersion;
    let result: MatchState["leaderboard"];
    try {
      const entries = await get<LeaderboardEntry[]>(matchPath + "/leaderboard", signal);
      const valid = Array.isArray(entries) && entries.every(entry =>
        typeof entry?.userId === "string" && typeof entry.name === "string" && Number.isFinite(entry.points)
      );
      result = valid ? entries : "error";
    } catch {
      result = "error";
    }
    leaderboardPending = false;
    if (signal.aborted) return;
    // Events received during this request need a newer snapshot. Coalesce
    // them into one trailing request and never publish the superseded result.
    if (version !== leaderboardVersion) {
      void loadLeaderboard();
      return;
    }
    leaderboard = result;
    update();
  }

  function completesOver(ball: Ball) {
    if (!ball.isLegal) return false;
    const key = `${ball.innings}:${ball.over}`;
    const previous = legalByOver.get(key) ?? 0;
    legalByOver.set(key, Math.min(previous + 1, 6));
    return previous === 5;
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
    url.search = new URLSearchParams({ matchId, since: String(cursor()) }).toString();
    try {
      socket = new WebSocket(url);
    } catch {
      reconnect();
      return;
    }
    const active = socket;
    let replayThrough = historyEnd;
    socket.onopen = status === "connecting"
      ? () => update(cursor() >= replayThrough ? "live" : "replaying")
      : checkReplay;

    async function checkReplay() {
      refreshLeaderboard();
      // The hub sends no end-of-replay marker. Check the committed high-water
      // mark without buffering frames or adding HTTP results to the feed.
      const since = cursor();
      replayThrough = Infinity;
      update("replaying");
      try {
        const snapshot = await get<{ balls: Ball[] }>(matchPath + "/balls?since=" + since,
          AbortSignal.any([signal, AbortSignal.timeout(10000)]));
        if (socket !== active) return;
        replayThrough = snapshot.balls.at(-1)?.seq ?? since;
        if (cursor() >= replayThrough) update("live");
      } catch {
        if (socket === active) reconnect();
      }
    }
    socket.onerror = socket.onclose = reconnect;
    socket.onmessage = event => {
      let frame: MatchFrame;
      try {
        frame = JSON.parse(event.data);
      } catch {
        reconnect();
        return;
      }
      if (frame?.type === "commentary") {
        const { seq, text } = frame;
        if (!Number.isSafeInteger(seq) || seq <= 0 || commentary.has(seq) ||
            typeof text !== "string" || !text.trim() || text.length > 160 || /[\r\n\u2028\u2029]/.test(text)) return;
        // Early lines become visible with the next update that includes their ball.
        commentary = new Map(commentary).set(seq, text);
        if (seq <= cursor()) update();
        return;
      }
      if (frame?.type === "chat") {
        const { message } = frame;
        if (!isChatMessage(message) || chat.some(item => item.id === message.id)) return;
        chat = [...chat.slice(-99), message];
        update();
        return;
      }
      if (frame?.type !== "ball" || frame.matchId !== matchId) return;
      // The hub guarantees ordered replay. Recover gaps from the server,
      // never from a cursor advanced past an unseen delivery.
      if (!isDelivery(frame) || frame.seq > cursor() + 1) return reconnect();
      if (frame.seq <= cursor()) return;
      balls = [...balls, frame];
      initialInnings = undefined;
      delay = 1000;
      update(cursor() >= replayThrough ? "live" : "replaying");
      if (completesOver(frame)) refreshLeaderboard();
    };
  }

  async function load() {
    update("loading");
    try {
      const history = await get<{ balls: Ball[] }>(matchPath + "/balls?since=0", signal);
      const matches = await get<Match[]>("/api/matches", signal);
      if (signal.aborted) return;
      matchIds = matches.map(row => row.id);
      match = matches.find(row => row.id === matchId);
      if (!match || !validInnings(match.currentInnings)) throw new Error("Match unavailable");
      const saved: Ball[] = [];
      for (const ball of history.balls) {
        if (!isDelivery(ball)) throw new Error("Invalid history");
        // Stop at the first hole. The hub can replay the rest from here.
        if (ball.seq > saved.length + 1) break;
        if (ball.seq > saved.length) saved.push(ball);
      }
      historyEnd = history.balls.at(-1)?.seq ?? 0;
      balls = saved;
      // Seed completion tracking without refetching already-scored history.
      for (const ball of saved) completesOver(ball);
      initialInnings = match.lastSeq === undefined ? match.currentInnings : undefined;
      window.addEventListener("offline", pause, { signal });
      window.addEventListener("online", () => {
        if (socket) return;
        clearTimeout(retry);
        connect("reconnecting");
      }, { signal });
      connect("connecting");
      refreshLeaderboard();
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
