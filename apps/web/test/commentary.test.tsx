// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";
import { followDemo } from "../src/match/followDemo";
import { MatchCentre } from "../src/app/MatchCentre";
import type { Ball } from "../src/match/match";
import * as matchModel from "../src/match/match";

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

it("shows the players once when the commentary already names them", () => {
  socket.receive({ type: "ball", ...ball(1) });
  socket.receive({ type: "commentary", seq: 1, text: "Bowler to Batter, wide, 1 run." });
  expect(rows()[0].match(/Bowler to Batter/g)).toHaveLength(1);
  expect(rows()[0]).toContain("Bowler to Batter, wide, 1 run.");
});

it("filters to boundaries and wickets without changing the over total", () => {
  socket.receive({ type: "ball", ...ball(1) });
  socket.receive({ type: "ball", ...ball(2), runsBat: 4 });
  socket.receive({ type: "ball", ...ball(3), runsBat: 0, isWicket: true, wicketType: "bowled" });
  const highlights = document.querySelector<HTMLButtonElement>('button[aria-label="Highlights"]')!;
  act(() => highlights.click());
  expect(rows().map(row => row.match(/#\d+/)?.[0])).toEqual(["#3", "#2"]);
  expect(feed().textContent).toContain("5 runs");
  socket.receive({ type: "ball", ...ball(4) });
  expect(rows()).toHaveLength(2);
  act(() => highlights.click());
  expect(rows()).toHaveLength(4);
});

it("holds the feed at the live edge when manually paused until resumed", () => {
  socket.receive({ type: "ball", ...ball(1) });
  const pause = document.querySelector<HTMLButtonElement>('button[aria-label="Pause commentary"]')!;
  act(() => pause.click());
  socket.receive({ type: "ball", ...ball(2) });
  act(() => { feed().dispatchEvent(new Event("scroll")); });
  expect(rows()).toHaveLength(1);
  act(() => jumpButton()!.click());
  expect(rows()).toHaveLength(2);
  expect(pause.getAttribute("aria-label")).toBe("Pause commentary");
});

it("presents each delivery as a cricket timeline entry with its sequence and commentary", () => {
  socket.receive({ type: "ball", ...ball(1) });
  socket.receive({ type: "commentary", seq: 1, text: "Wide down leg." });
  const entry = feed().querySelector(".delivery")!;
  expect(entry.querySelector("time")?.getAttribute("datetime")).toBe(ball(1).createdAt);
  expect(entry.textContent).toContain("#1");
  expect(entry.textContent).toContain("1st innings");
  expect(entry.querySelector(".delivery-line")?.textContent).toBe("Wide down leg.");
});

it("marks new live deliveries for entrance motion without reanimating existing deliveries", () => {
  socket.receive({ type: "ball", ...ball(1) });
  socket.receive({ type: "ball", ...ball(2) });
  const entries = feed().querySelectorAll("li");
  expect(entries[0].getAttribute("data-arriving")).toBe("true");
  expect(entries[1].hasAttribute("data-arriving")).toBe(false);
  socket.receive({ type: "commentary", seq: 1, text: "Wide down leg." });
  expect(entries[1].querySelector(".delivery-line")?.textContent).toBe("Wide down leg.");
  expect(entries[1].hasAttribute("data-arriving")).toBe(false);
});

it("does not recalculate the innings when only commentary changes", () => {
  const calculate = vi.spyOn(matchModel, "currentInnings");
  socket.receive({ type: "ball", ...ball(1) });
  const callsAfterBall = calculate.mock.calls.length;
  expect(callsAfterBall).toBeGreaterThan(0);
  socket.receive({ type: "commentary", seq: 1, text: "Wide down leg." });
  expect(calculate).toHaveBeenCalledTimes(callsAfterBall);
  calculate.mockRestore();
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
  request.mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json({ balls: [ball(2), ball(3)] }));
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
  expect(request).toHaveBeenCalledTimes(5);
});

function feed() {
  return document.querySelector<HTMLElement>('[aria-label="Commentary overs"]')!;
}

function jumpButton() {
  return Array.from(document.querySelectorAll("button")).find(button => button.textContent.includes("New commentary"));
}

it("groups by innings and over, collapses past overs and opens them in sequence order", () => {
  socket.receive({ type: "ball", ...ball(1) });
  socket.receive({ type: "ball", ...ball(2) });
  socket.receive({ type: "ball", ...ball(3), over: 1 });
  socket.receive({ type: "ball", ...ball(4), innings: 2 });
  const toggles = feed().querySelectorAll<HTMLButtonElement>("button[aria-expanded]");
  expect(Array.from(toggles, button => button.getAttribute("aria-expanded"))).toEqual(["false", "false"]);
  expect(toggles[0].textContent).toContain("Over 2");
  expect(toggles[1].textContent).toContain("2 runs");
  const controlled = document.getElementById(toggles[1].getAttribute("aria-controls")!);
  expect(controlled).toBeTruthy();
  expect(controlled?.hidden).toBe(true);
  expect(rows()).toEqual([expect.stringContaining("#4")]);
  act(() => toggles[1].click());
  expect(toggles[1].getAttribute("aria-expanded")).toBe("true");
  expect(controlled?.hidden).toBe(false);
  expect(rows().map(row => row.match(/#\d+/)?.[0])).toEqual(["#4", "#2", "#1"]);
  act(() => toggles[1].click());
  expect(rows()).toHaveLength(1);
});

it("features the highest matched sequence even when its line precedes the ball and an older line arrives late", () => {
  socket.receive({ type: "ball", ...ball(1) });
  socket.receive({ type: "commentary", seq: 2, text: "Clipped through midwicket." });
  expect(feed().textContent).not.toContain("Clipped");
  socket.receive({ type: "ball", ...ball(2), freeHit: true });
  socket.receive({ type: "commentary", seq: 1, text: "Wide down leg." });
  const latest = feed().querySelector('[aria-current="true"]')!;
  expect(latest.textContent).toContain("Latest commentary");
  for (const part of ["0.1", "Bowler to Batter", "Free hit", "1 run", "Clipped through midwicket."]) {
    expect(latest.textContent).toContain(part);
  }
  expect(latest.textContent).not.toContain("Wide down leg.");
});

it("holds the reading position across a late line and over change until New commentary is pressed", () => {
  socket.receive({ type: "ball", ...ball(1) });
  const viewport = feed();
  viewport.scrollTop = 180;
  act(() => { viewport.dispatchEvent(new Event("scroll")); });
  socket.receive({ type: "commentary", seq: 1, text: "Wide down leg." });
  expect(jumpButton()).toBeDefined();
  socket.receive({ type: "ball", ...ball(2), over: 1 });
  expect(viewport.scrollTop).toBe(180);
  expect(rows()[0]).toContain("#1");
  act(() => jumpButton()!.click());
  expect(viewport.scrollTop).toBe(0);
  expect(rows()[0]).toContain("#2");
  expect(jumpButton()).toBeUndefined();
  viewport.scrollTop = 12;
  act(() => { viewport.dispatchEvent(new Event("scroll")); });
  socket.receive({ type: "commentary", seq: 2, text: "Pushed to cover." });
  expect(viewport.scrollTop).toBe(0);
  expect(rows()[0]).toContain("Pushed to cover.");
  expect(jumpButton()).toBeUndefined();
});

it("keeps the latest line visible across an over change without duplicating it when expanded", () => {
  socket.receive({ type: "ball", ...ball(1) });
  socket.receive({ type: "commentary", seq: 1, text: "Wide down leg." });
  socket.receive({ type: "ball", ...ball(2), over: 1 });
  expect(feed().querySelector('[aria-current]')?.textContent).toContain("Wide down leg.");
  const toggle = feed().querySelector<HTMLButtonElement>("button[aria-expanded]")!;
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  act(() => toggle.click());
  expect(feed().textContent.match(/Wide down leg\./g)).toHaveLength(1);
  socket.receive({ type: "commentary", seq: 2, text: "Off the mark." });
  expect(feed().querySelector('[aria-current]')?.textContent).toContain("Off the mark.");
});

it("follows the bottom in oldest-first mode only while near it", () => {
  socket.receive({ type: "ball", ...ball(1) });
  const viewport = feed();
  Object.defineProperties(viewport, { scrollHeight: { value: 900 }, clientHeight: { value: 400 } });
  const sort = document.querySelector<HTMLButtonElement>('section[aria-labelledby="feed-title"] button')!;
  act(() => sort.click());
  viewport.scrollTop = 150;
  act(() => { viewport.dispatchEvent(new Event("scroll")); });
  socket.receive({ type: "ball", ...ball(2) });
  expect(viewport.scrollTop).toBe(150);
  expect(jumpButton()).toBeDefined();
  viewport.scrollTop = 490;
  act(() => { viewport.dispatchEvent(new Event("scroll")); });
  expect(jumpButton()).toBeUndefined();
  expect(rows().at(-1)).toContain("#2");
});

it("returns to the live end after new balls arrive while another tab is open", () => {
  socket.receive({ type: "ball", ...ball(1) });
  const viewport = feed();
  const tabs = document.querySelectorAll<HTMLButtonElement>('[role="tab"]');
  Object.defineProperty(viewport, "scrollHeight", { get: () => viewport.closest("[hidden]") ? 0 : 900 });
  act(() => document.querySelector<HTMLButtonElement>('section[aria-labelledby="feed-title"] button')!.click());
  act(() => tabs[1].click());
  socket.receive({ type: "ball", ...ball(2) });
  act(() => tabs[0].click());
  expect(viewport.scrollTop).toBe(900);
});

it("shows both extra runs and a counted wicket on a free hit", () => {
  socket.receive({ type: "ball", ...ball(1), freeHit: true, extrasType: "no_ball", extrasRuns: 2,
    runsBat: 1, isWicket: true, wicketType: "run_out" });
  for (const part of ["Free hit", "Wicket", "run out", "No ball", "2 extras", "3 runs"]) {
    expect(rows()[0]).toContain(part);
  }
});

it("labels outcomes and dismissal types for distinct timeline colors", () => {
  socket.receive({ type: "ball", ...ball(1), extrasType: "none", extrasRuns: 0, isLegal: true, runsBat: 6 });
  socket.receive({ type: "ball", ...ball(2), isWicket: true, wicketType: "caught", freeHit: false });
  socket.receive({ type: "ball", ...ball(3), isWicket: true, wicketType: "stumped", freeHit: false });
  socket.receive({ type: "ball", ...ball(4), freeHit: true });
  const entries = feed().querySelectorAll(".delivery");
  expect(entries[3].querySelector('[data-tone="six"]')).not.toBeNull();
  expect(entries[2].querySelector('[data-tone="wicket"][data-dismissal="caught"]')).not.toBeNull();
  expect(entries[1].querySelector('[data-tone="wicket"][data-dismissal="stumped"]')).not.toBeNull();
  expect(entries[0].querySelector('[data-tone="free-hit"]')?.textContent).toBe("Free hit");
});
