import type { Ball, Match } from "./match";

export type MatchState = {
  connection: "loading" | "error" | "connecting" | "live" | "disconnected" | "reconnecting";
  balls: readonly Ball[];
  initialInnings?: number;
};

async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error("Could not load match");
  return response.json();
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
  const cursor = () => balls.at(-1)?.seq ?? 0;
  const update = (connection: MatchState["connection"]) => publish({ balls, initialInnings, connection });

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
      let frame: Ball & { type: string };
      try {
        frame = JSON.parse(event.data);
      } catch {
        reconnect();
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
