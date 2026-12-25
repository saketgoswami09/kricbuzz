import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Leaderboard } from "../src/features/predictions/Leaderboard";
import { followDemo, type MatchState } from "../src/match/followDemo";
import type { Ball } from "../src/match/match";

function ball(seq: number, values: Partial<Ball> = {}): Ball {
  return {
    id: seq, matchId: "demo", seq, innings: 1, over: 0, ballInOver: 6,
    nonStriker: null, freeHit: false, batter: "Batter", bowler: "Bowler",
    runsBat: 1, extrasRuns: 0, extrasType: "none", isLegal: true,
    isWicket: false, wicketType: null, createdAt: "2026-01-01T00:00:00Z", ...values
  };
}

class Socket {
  static instances: Socket[] = [];
  onopen?: () => void;
  onclose?: () => void;
  onmessage?: (event: { data: string }) => void;
  constructor(public url: string) {
    Socket.instances.push(this);
  }
  close() {}
  send(row: Ball) {
    this.onmessage?.({ data: JSON.stringify({ type: "ball", ...row }) });
  }
}

const entries = (points: number) => [{ userId: "a", name: "Asha", points }];
const flush = () => vi.advanceTimersByTimeAsync(0);

describe("live leaderboard", () => {
  let stop: (() => void) | undefined;
  let state: MatchState;
  let requests: { resolve: (response: Response) => void; reject: (error: Error) => void }[];
  const markup = () => renderToStaticMarkup(<Leaderboard leaderboard={state.leaderboard} />);

  afterEach(() => {
    stop?.();
    stop = undefined;
    Socket.instances = [];
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  async function start(history: Ball[] = []) {
    requests = [];
    vi.useFakeTimers();
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("location", new URL("https://example.test/"));
    vi.stubGlobal("WebSocket", Socket);
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url.endsWith("/leaderboard")) {
        return new Promise<Response>((resolve, reject) => { requests.push({ resolve, reject }); });
      }
      if (url === "/api/matches") return Promise.resolve(Response.json([{ id: "demo", currentInnings: 1 }]));
      if (url === "/api/matches/demo/balls?since=0" && !Socket.instances.length) {
        return Promise.resolve(Response.json({ balls: history }));
      }
      expect(url).toMatch(/^\/api\/matches\/demo\/balls\?since=\d+$/);
      return Promise.resolve(Response.json({ balls: [] }));
    }));
    stop = followDemo(next => { state = next; });
    await flush();
    const socket = Socket.instances[0];
    socket.onopen?.();
    return socket;
  }

  async function resolve(index: number, points: number) {
    requests[index].resolve(Response.json(entries(points)));
    await flush();
  }

  async function reconnect(socket: Socket) {
    socket.onclose?.();
    await vi.advanceTimersByTimeAsync(1000);
    const replay = Socket.instances.at(-1)!;
    replay.onopen?.();
    await flush();
    return replay;
  }

  it("keeps the initial fetch and renders its rankings without refetching historical overs", async () => {
    await start(Array.from({ length: 6 }, (_, i) => ball(i + 1)));
    expect(markup()).toContain("Loading leaderboard");
    expect(requests).toHaveLength(1);
    await resolve(0, 10);
    expect(markup()).toContain("Asha");
    expect(markup()).toContain(">10<");
    expect(requests).toHaveLength(1);
  });

  it("refreshes on the sixth legal delivery, including a partial over loaded from history", async () => {
    const socket = await start([ball(1), ball(2)]);
    await resolve(0, 3);
    for (let seq = 3; seq <= 5; seq++) socket.send(ball(seq));
    expect(requests).toHaveLength(1);
    socket.send(ball(6));
    expect(requests).toHaveLength(2);
    expect(markup()).toContain(">3<");
    await resolve(1, 13);
    expect(markup()).toContain(">13<");
  });

  it("does not count wides or no-balls toward six legal deliveries", async () => {
    const socket = await start();
    await resolve(0, 0);
    for (let seq = 1; seq <= 5; seq++) socket.send(ball(seq));
    socket.send(ball(6, { isLegal: false, extrasType: "wide", extrasRuns: 1 }));
    socket.send(ball(7, { isLegal: false, extrasType: "no_ball", extrasRuns: 1 }));
    expect(requests).toHaveLength(1);
    socket.send(ball(8));
    expect(requests).toHaveLength(2);
    await resolve(1, 10);
  });

  it("counts each innings and over independently and ignores foreign balls", async () => {
    const socket = await start();
    await resolve(0, 0);
    for (let seq = 1; seq <= 5; seq++) socket.send(ball(seq));
    socket.send(ball(6, { matchId: "other" }));
    socket.send(ball(6, { over: 1 }));
    for (let seq = 7; seq <= 11; seq++) socket.send(ball(seq, { innings: 2 }));
    expect(requests).toHaveLength(1);
    socket.send(ball(12, { innings: 2 }));
    expect(requests).toHaveLength(2);
    await resolve(1, 10);
  });

  it("suppresses repeated completions in replay, including historical completed overs", async () => {
    const history = Array.from({ length: 6 }, (_, i) => ball(i + 1));
    const socket = await start(history);
    await resolve(0, 10);
    for (let seq = 7; seq <= 12; seq++) socket.send(ball(seq, { over: 1 }));
    await resolve(1, 20);
    const replay = await reconnect(socket);
    expect(requests).toHaveLength(3); // One refresh for the reconnect itself.
    await resolve(2, 20);
    for (const row of [...history, ...Array.from({ length: 6 }, (_, i) => ball(i + 7, { over: 1 }))]) {
      replay.send(row);
    }
    await flush();
    expect(requests).toHaveLength(3);
    expect(state.balls).toHaveLength(12);
  });

  it("refreshes after reconnect even when no new balls are replayed", async () => {
    const socket = await start([ball(1)]);
    await resolve(0, 3);
    const replay = await reconnect(socket);
    expect(String(replay.url)).toContain("since=1");
    expect(requests).toHaveLength(2);
    await resolve(1, 13);
    expect(markup()).toContain(">13<");
    expect(state.balls).toHaveLength(1);
    expect(state.connection).toBe("live");
  });

  it("refreshes once when replay completes an over missed while offline", async () => {
    const socket = await start(Array.from({ length: 5 }, (_, i) => ball(i + 1)));
    await resolve(0, 3);
    const replay = await reconnect(socket);
    await resolve(1, 13);
    replay.send(ball(6));
    replay.send(ball(6));
    expect(requests).toHaveLength(3);
    await resolve(2, 13);
    expect(state.leaderboard).toEqual(entries(13));
    expect(state.balls).toHaveLength(6);
  });

  it.each(["success", "failure"])("coalesces overlapping triggers and ignores a stale %s", async result => {
    const socket = await start();
    await resolve(0, 3);
    for (let seq = 1; seq <= 6; seq++) socket.send(ball(seq));
    const replay = await reconnect(socket);
    for (let seq = 7; seq <= 12; seq++) replay.send(ball(seq, { over: 1 }));
    expect(requests).toHaveLength(2);
    if (result === "success") requests[1].resolve(Response.json(entries(10)));
    else requests[1].reject(new Error("Unavailable"));
    await flush();
    expect(state.leaderboard).toEqual(entries(3));
    expect(requests).toHaveLength(3);
    await resolve(2, 23);
    expect(state.leaderboard).toEqual(entries(23));
    expect(requests).toHaveLength(3);
  });

  it("discards a pending initial response after an over completes", async () => {
    const socket = await start();
    for (let seq = 1; seq <= 6; seq++) socket.send(ball(seq));
    expect(requests).toHaveLength(1);
    await resolve(0, 0);
    expect(state.leaderboard).toBe("loading");
    expect(requests).toHaveLength(2);
    await resolve(1, 10);
    expect(state.leaderboard).toEqual(entries(10));
  });

  it("does not publish or start a queued refresh after cleanup", async () => {
    const socket = await start();
    for (let seq = 1; seq <= 6; seq++) socket.send(ball(seq));
    const previous = state;
    stop?.();
    await resolve(0, 0);
    expect(state).toBe(previous);
    expect(requests).toHaveLength(1);
  });
});
