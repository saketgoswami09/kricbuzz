// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";
import { followDemo } from "../src/followDemo";
import { MatchCentre } from "../src/MatchCentre";
import type { Ball } from "../src/match";

function ball(seq: number): Ball {
  return {
    id: 40 + seq, matchId: "demo", seq, innings: 1, over: 0, ballInOver: 1,
    batter: "Batter", nonStriker: null, freeHit: false, bowler: "Bowler", runsBat: seq === 1 ? 0 : 1,
    extrasType: seq === 1 ? "wide" : "none", extrasRuns: seq === 1 ? 1 : 0,
    isLegal: seq !== 1, isWicket: false, wicketType: null, createdAt: "2026-01-01T00:00:00Z"
  };
}

let socket: Socket;
class Socket {
  onopen?: () => void;
  onmessage?: (event: MessageEvent) => void;
  constructor(public url: string) { socket = this; }
  close() {}
  receive(frame: object) {
    const data = JSON.stringify(frame);
    act(() => this.onmessage?.(new MessageEvent("message", { data })));
  }
}

function rows() {
  return Array.from(document.querySelectorAll('section[aria-labelledby="feed-title"] li'), li => li.textContent);
}

const request = vi.fn<typeof fetch>();

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("fetch", request);
  request.mockReset()
    .mockResolvedValueOnce(Response.json({ balls: [] }))
    .mockResolvedValueOnce(Response.json([{ id: "demo", currentInnings: 1 }]))
    .mockResolvedValueOnce(Response.json([]));
  const root = createRoot(document.body);
  let stop!: () => void;
  await act(async () => {
    stop = followDemo(state => root.render(<MatchCentre state={state} retry={() => {}} />));
  });
  act(() => socket.onopen?.());
  return () => {
    stop();
    act(() => root.unmount());
    vi.unstubAllGlobals();
  };
});

it("buffers the first line for a future ball without creating a row or changing ball order", () => {
  socket.receive({ type: "commentary", seq: 2, text: "A single." });
  socket.receive({ type: "commentary", seq: 2, text: "Duplicate." });
  expect(rows()).toEqual([]);
  socket.receive({ type: "ball", ...ball(1) });
  expect(rows()).toEqual([expect.stringContaining("#1")]);
  expect(document.body.textContent).not.toContain("A single.");
  socket.receive({ type: "ball", ...ball(2) });
  expect(rows()).toEqual([expect.stringContaining("#2"), expect.stringContaining("#1")]);
  expect(rows()[0]).toContain("A single.");
  expect(document.body.textContent).not.toContain("Duplicate.");
  expect(document.body.textContent).toContain("2/0");
});

it("renders a delayed line once under its own delivery even when over labels repeat", () => {
  socket.receive({ type: "ball", ...ball(1) });
  socket.receive({ type: "ball", ...ball(2) });
  socket.receive({ type: "commentary", seq: 1, text: "   " });
  socket.receive({ type: "commentary", seq: 1, text: 42 });
  socket.receive({ type: "commentary", seq: 1, text: "Wide down leg." });
  socket.receive({ type: "commentary", seq: 1, text: "Wide down leg." });
  socket.receive({ type: "commentary", seq: 1, text: "Replacement." });
  expect(rows()[0]).not.toContain("Wide down leg.");
  expect(rows()[1]).toMatch(/Bowler to Batter.*Wide down leg\./);
  expect(document.body.textContent?.match(/Wide down leg\./g)).toHaveLength(1);
  expect(document.body.textContent).not.toContain("Replacement.");
  const sort = document.querySelector<HTMLButtonElement>('section[aria-labelledby="feed-title"] button')!;
  act(() => sort.click());
  expect(rows()[0]).toContain("Wide down leg.");
  expect(rows()[1]).not.toContain("Wide down leg.");
});

it("keeps chat and commentary separate when they share text and arrive between balls", () => {
  socket.receive({ type: "ball", ...ball(1) });
  const message = { id: "2", userId: "a", name: "Asha", text: "One run.", createdAt: ball(1).createdAt };
  socket.receive({ type: "chat", message });
  socket.receive({ type: "commentary", seq: 2, text: message.text });
  socket.receive({ type: "chat", message });
  socket.receive({ type: "ball", ...ball(2) });
  const chat = document.querySelectorAll('section[aria-labelledby="chat-title"] li');
  expect(chat).toHaveLength(1);
  expect(chat[0].textContent).toContain(message.text);
  expect(rows()[0]).toContain(message.text);
  expect(rows()[1]).not.toContain(message.text);
});

it("resumes from the last ball and keeps received lines without fetching commentary history", async () => {
  socket.receive({ type: "ball", ...ball(1) });
  socket.receive({ type: "commentary", seq: 1, text: "One wide." });
  socket.receive({ type: "commentary", seq: 3, text: "Another single." });
  act(() => { window.dispatchEvent(new Event("offline")); });
  act(() => { window.dispatchEvent(new Event("online")); });
  expect(new URL(socket.url).searchParams.get("since")).toBe("1");
  request.mockResolvedValueOnce(Response.json({ balls: [ball(2), ball(3)] }));
  await act(async () => { socket.onopen?.(); });
  expect(request).toHaveBeenLastCalledWith("/api/matches/demo/balls?since=1", expect.anything());
  socket.receive({ type: "commentary", seq: 1, text: "Duplicate." });
  socket.receive({ type: "ball", ...ball(2) });
  expect(document.querySelector(".status")?.textContent).toBe("Replaying");
  socket.receive({ type: "ball", ...ball(3) });
  expect(document.querySelector(".status")?.textContent).toBe("Live");
  expect(rows()[0]).toContain("Another single.");
  expect(rows()[1]).toContain("#2");
  expect(rows()[2]).toContain("One wide.");
  expect(request).toHaveBeenCalledTimes(4);
});
