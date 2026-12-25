import { afterEach, describe, expect, it, vi } from "vitest";
import { currentInnings, type Ball } from "../src/match/match";
import { followDemo, type MatchState } from "../src/match/followDemo";
import { createInitialState, createSeededRng, generateBall } from "../../server/src/simulator";

function ball(seq: number, values: Partial<Ball> = {}): Ball {
  return {
    id: seq, matchId: "demo", seq, innings: 1, over: 0, ballInOver: 1,
    nonStriker: null, freeHit: false,
    batter: "Batter", bowler: "Bowler", runsBat: 1, extrasRuns: 0,
    extrasType: "none", isLegal: true, isWicket: false, wicketType: null,
    createdAt: "2026-01-01T00:00:00Z", ...values
  };
}

describe("current innings", () => {
  it("keeps the team names but ignores a snapshot ahead of the ball cursor", () => {
    const history = [ball(1, { runsBat: 4 })];
    const match = {
      ...currentInnings(history), id: "demo", status: "live", createdAt: history[0].createdAt,
      team1: "Lions", team2: "Tigers", lastSeq: 2, currentInnings: 2
    };
    expect(currentInnings(history, undefined, match)).toMatchObject({
      innings: 1, battingTeam: "Lions", bowlingTeam: "Tigers", target: null
    });
    expect(currentInnings([...history, ball(2, { innings: 2 })], undefined, match))
      .toMatchObject({ innings: 2, lastSeq: 2 });
  });

  it("scores only the last contiguous innings and respects illegal deliveries", () => {
    const history = [
      ball(1, { runsBat: 6 }), ball(2, { innings: 2 }), ball(3, { innings: 3 }),
      ball(4, { innings: 3, isLegal: false, extrasType: "no_ball", extrasRuns: 1,
        isWicket: true, wicketType: "caught" }),
      ball(5, { innings: 3, runsBat: 0, isLegal: false, extrasType: "wide", extrasRuns: 1 }),
      ball(6, { innings: 3, runsBat: 0, isWicket: true, wicketType: "bowled" })
    ];
    expect(currentInnings(history, 3).score).toMatchObject({ runs: 4, wickets: 1, overs: "0.2" });
  });

  it("honours an empty new innings on load and resets immediately after a live chase", () => {
    expect(currentInnings([ball(1)], 2)).toMatchObject({ innings: 2, score: { runs: 0 } });
    expect(currentInnings([ball(1), ball(2, { innings: 2, runsBat: 2 })]))
      .toMatchObject({ innings: 3, score: { runs: 0, overs: "0.0" }, over: [] });
    expect(currentInnings([ball(1, { innings: 3 }), ball(2, { innings: 4, runsBat: 2 })]))
      .toMatchObject({ innings: 5, score: { runs: 0, overs: "0.0" }, over: [] });
  });

  it("starts the next over after six legal balls", () => {
    const history = Array.from({ length: 6 }, (_, i) => ball(i + 1, { ballInOver: i + 1 }));
    expect(currentInnings(history)).toMatchObject({ score: { overs: "1.0" }, over: [] });
  });

  it("tracks the demo through multiple live innings and restarts", () => {
    const rng = createSeededRng(1);
    const history: Ball[] = [];
    let state = createInitialState();
    for (let seq = 1; seq <= 600; seq++) {
      const next = generateBall(state, rng);
      history.push(ball(seq, next.ball));
      state = next.state;
      const { innings, score } = currentInnings(history);
      expect({ innings, ...score }).toMatchObject({
        innings: state.innings, wickets: state.wickets,
        runs: state.runs, legalBalls: state.legalBalls
      });
    }
  });
});

class Socket {
  static instances: Socket[] = [];
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: () => void;
  close = vi.fn();
  constructor(public url: string) {
    Socket.instances.push(this);
  }
  sendBall(row: Ball) {
    this.onmessage?.({ data: JSON.stringify({ type: "ball", ...row }) });
  }
}

describe("demo match subscription", () => {
  let stop: () => void;
  let state: MatchState;
  afterEach(() => {
    stop();
    Socket.instances = [];
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  async function start(history: Ball[], status = 200, currentInnings = 1, leaderboard = Promise.resolve(Response.json([]))) {
    vi.useFakeTimers();
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("location", new URL("https://example.test/"));
    vi.stubGlobal("WebSocket", Socket);
    const fetch = vi.fn(async (url: string) => {
      if (url === "/api/matches/demo/leaderboard") return leaderboard;
      if (url === "/api/matches/demo/balls?since=3") return Response.json({ balls: [ball(4), ball(5)] });
      if (url === "/api/matches/demo/balls?since=1") return Response.json({ balls: [] });
      expect(Socket.instances).toHaveLength(0);
      if (url === "/api/matches") return Response.json([{ id: "demo", currentInnings }], { status });
      expect(url).toBe("/api/matches/demo/balls?since=0");
      return Response.json({ balls: history });
    });
    vi.stubGlobal("fetch", fetch);
    stop = followDemo(next => { state = next; });
    await vi.advanceTimersByTimeAsync(0);
    return Socket.instances[0];
  }

  it("retains match identifiers without caching their scores", async () => {
    await start([]);
    expect(state.matches).toEqual(["demo"]);
  });

  it("exposes a known initial history gap as replaying until the missing balls arrive", async () => {
    const socket = await start([ball(1), ball(3)]);
    socket.onopen?.();
    expect(state.connection).toBe("replaying");
    socket.sendBall(ball(2));
    expect(state.connection).toBe("replaying");
    socket.sendBall(ball(3));
    expect(state.connection).toBe("live");
  });

  it("opens the socket while the leaderboard is pending and keeps live state when it resolves", async () => {
    let resolve!: (response: Response) => void;
    const pending = new Promise<Response>(done => { resolve = done; });
    const socket = await start([], 200, 1, pending);
    socket.onopen?.();
    expect(state.leaderboard).toBe("loading");
    socket.sendBall(ball(1));
    const entries = [{ userId: "a", name: "Asha", points: 10 }];
    resolve(Response.json(entries));
    await vi.advanceTimersByTimeAsync(0);
    expect(state.leaderboard).toEqual(entries);
    expect(state.connection).toBe("live");
    expect(state.balls).toHaveLength(1);
  });

  it("isolates leaderboard failures from the live match", async () => {
    const socket = await start([], 200, 1, Promise.resolve(Response.json({}, { status: 503 })));
    socket.onopen?.();
    expect(state.leaderboard).toBe("error");
    expect(state.connection).toBe("live");
  });

  it("keeps chat separate from the ball cursor across reconnects", async () => {
    const socket = await start([ball(1)]);
    socket.onopen?.();
    const message = { id: "42", userId: "a", name: "Asha", text: "Great catch!", createdAt: ball(1).createdAt };
    socket.onmessage?.({ data: JSON.stringify({ type: "chat", message }) });
    socket.onmessage?.({ data: JSON.stringify({ type: "chat", message: { text: 42 } }) });
    expect(state.chat).toEqual([message]);
    expect(state.leaderboard).toEqual([]);
    expect(state.balls).toHaveLength(1);
    socket.onclose?.();
    await vi.advanceTimersByTimeAsync(1000);
    const replay = Socket.instances[1];
    expect(String(replay.url)).toContain("since=1");
    replay.onopen?.();
    replay.sendBall(ball(2));
    expect(state.chat).toEqual([message]);
    expect(state.balls.map(row => row.seq)).toEqual([1, 2]);
  });

  it("loads and follows innings beyond the first cycle", async () => {
    const socket = await start([ball(1, { innings: 3 })], 200, 3);
    socket.onopen?.();
    socket.sendBall(ball(2, { innings: 3, runsBat: 4 }));
    expect(state.connection).toBe("live");
    expect(currentInnings(state.balls)).toMatchObject({ innings: 3, score: { runs: 5 } });
  });

  it("loads before connecting, ignores duplicate and foreign balls, then resumes from the latest", async () => {
    const socket = await start([ball(1), ball(2)]);
    expect(String(socket.url)).toBe("wss://example.test/ws?matchId=demo&since=2");
    socket.onopen?.();
    socket.sendBall(ball(2));
    socket.sendBall(ball(3, { matchId: "other" }));
    socket.sendBall(ball(3, { runsBat: 4 }));
    socket.sendBall(ball(3));
    expect(state.balls.map(b => b.runsBat)).toEqual([1, 1, 4]);
    socket.onclose?.();
    expect(state.connection).toBe("disconnected");
    await vi.advanceTimersByTimeAsync(1000);
    const replay = Socket.instances[1];
    expect(state.connection).toBe("reconnecting");
    expect(String(replay.url)).toContain("since=3");
    replay.onopen?.();
    expect(state.connection).toBe("replaying");
    replay.sendBall(ball(3));
    replay.sendBall(ball(4));
    await vi.advanceTimersByTimeAsync(0);
    expect(state.connection).toBe("replaying");
    expect(state.balls.map(b => b.seq)).toEqual([1, 2, 3, 4]);
    replay.sendBall(ball(5));
    expect(state.connection).toBe("live");
  });

  it("never advances past a gap and requests replay from the contiguous cursor", async () => {
    const socket = await start([]);
    expect(String(socket.url)).toContain("since=0");
    socket.onopen?.();
    socket.sendBall(ball(1));
    socket.sendBall(ball(3));
    expect(state.balls.map(b => b.seq)).toEqual([1]);
    await vi.advanceTimersByTimeAsync(1000);
    const replay = Socket.instances[1];
    expect(String(replay.url)).toContain("since=1");
    replay.onopen?.();
    replay.sendBall(ball(2));
    replay.sendBall(ball(3));
    expect(state.balls.map(b => b.seq)).toEqual([1, 2, 3]);
  });

  it("does not reconnect after cleanup", async () => {
    const socket = await start([]);
    socket.onclose?.();
    stop();
    await vi.advanceTimersByTimeAsync(10000);
    expect(Socket.instances).toHaveLength(1);
  });

  it("marks an offline browser disconnected immediately and resumes on network return", async () => {
    const socket = await start([ball(1)]);
    socket.onopen?.();
    window.dispatchEvent(new Event("offline"));
    expect(state.connection).toBe("disconnected");
    expect(socket.close).toHaveBeenCalledOnce();
    window.dispatchEvent(new Event("online"));
    expect(String(Socket.instances[1].url)).toContain("since=1");
    await vi.advanceTimersByTimeAsync(1000);
    expect(Socket.instances).toHaveLength(2);
  });

  it("resumes from the valid prefix if history contains a sequence gap", async () => {
    const socket = await start([ball(1), ball(1), ball(3)]);
    expect(state.balls.map(row => row.seq)).toEqual([1]);
    expect(String(socket.url)).toContain("since=1");
  });

  it("keeps the cursor on the last valid frame after a malformed free hit", async () => {
    const socket = await start([ball(1)]);
    socket.onopen?.();
    socket.onmessage?.({ data: JSON.stringify({ ...ball(2), type: "ball", freeHit: "false" }) });
    expect(state.connection).toBe("disconnected");
    expect(state.balls).toHaveLength(1);
  });

  it("keeps the cursor on the last valid frame after a malformed wicket", async () => {
    const socket = await start([ball(1)]);
    socket.onopen?.();
    socket.onmessage?.({ data: JSON.stringify({ ...ball(2), type: "ball", isWicket: true, wicketType: 42 }) });
    expect(state.connection).toBe("disconnected");
    await vi.advanceTimersByTimeAsync(1000);
    expect(String(Socket.instances[1].url)).toContain("since=1");
  });

  it("reports failed HTTP loads without opening a socket", async () => {
    await start([], 500);
    expect(state.connection).toBe("error");
    expect(Socket.instances).toHaveLength(0);
  });
});
