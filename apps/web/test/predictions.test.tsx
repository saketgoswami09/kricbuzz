// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MatchCentre } from "../src/app/MatchCentre";
import type { MatchState } from "../src/match/followDemo";
import type { Ball } from "../src/match/match";

const token = "a".repeat(64);
const request = vi.fn<typeof fetch>();
let root: Root;

function render(balls: Ball[] = [], initialInnings = 3, connection: MatchState["connection"] = "live") {
  const state: MatchState = { balls, initialInnings, connection, leaderboard: [], chat: [] };
  act(() => root.render(<MatchCentre state={state} retry={() => {}} />));
}

function ball(seq: number, changes: Partial<Ball> = {}): Ball {
  return {
    id: seq, seq, matchId: "demo", innings: 3, over: Math.floor((seq - 1) / 6),
    nonStriker: null, freeHit: false,
    ballInOver: (seq - 1) % 6 + 1, bowler: "Bowler", batter: "Batter", runsBat: 1,
    extrasRuns: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null,
    createdAt: "2026-01-01T00:00:00Z", ...changes
  };
}

it("keeps a delivery visible while reading history and updates the latest ball separately", () => {
  render([ball(1)]);
  const feed = document.querySelector<HTMLElement>('[aria-labelledby="feed-title"]')!;
  const viewport = document.querySelector<HTMLElement>('[aria-label="Commentary overs"]')!;
  viewport.scrollTop = 140;
  act(() => { viewport.dispatchEvent(new Event("scroll")); });
  render([ball(1), ball(2, { runsBat: 6 })]);
  expect(document.querySelector('[aria-label="Latest ball"]')?.textContent).toContain("0.2");
  expect(feed.textContent).not.toContain("#2");
  const resume = [...feed.querySelectorAll("button")].find(b => b.textContent?.includes("New commentary"));
  act(() => resume!.click());
  expect(feed.textContent).toContain("#2");
});

it("opens directly on Live with the score and no match list", () => {
  render([ball(1, { runsBat: 4 })]);
  expect(document.querySelector('nav [aria-pressed="true"]')?.textContent).toBe("Live");
  expect(document.querySelector("nav")?.textContent).not.toContain("Matches");
  expect(document.querySelector("#matches-title")).toBeNull();
  expect(document.querySelector('[aria-current="true"]')?.textContent).toContain("4/0");
  expect(document.querySelector("#match-title")!.closest("[hidden]")).toBeNull();
});

it("opens commentary first and switches panels below the live score without losing predictions", () => {
  render([ball(1, { runsBat: 4 })]);
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  expect(tabs.map(tab => tab.textContent)).toEqual(["Live commentary", "Live chat", "Leaderboard", "Scorecard"]);
  const visible = () => document.querySelector('[role="tabpanel"]:not([hidden])')!;
  expect(visible().querySelector("#feed-title")).toBeTruthy();
  act(() => tabs[1].click());
  expect(visible().querySelector("#chat-title")).toBeTruthy();
  expect(document.querySelector("#feed-title")!.closest("[hidden]")).toBeTruthy();
  act(() => tabs[2].click());
  expect(visible().textContent).toContain("No scored predictions yet");
  choose("6-10");
  act(() => { tabs[2].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
  expect(document.activeElement).toBe(tabs[3]);
  expect(visible().textContent).toContain("Batter");
  render([ball(1, { runsBat: 4 }), ball(2, { runsBat: 6 })]);
  expect(visible().querySelector("tbody tr")?.textContent).toContain("10");
  expect(document.querySelector("#match-title")!.closest("[hidden]")).toBeNull();
  act(() => tabs[2].click());
  expect(visible().querySelector<HTMLInputElement>("input:checked")?.value).toBe("6-10");
});

it("opens every match panel from mobile navigation and keeps desktop selection in sync", () => {
  render([ball(1)]);
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('nav button')];
  for (const [label, title] of [["Chat", "Live chat"], ["Ranks", "Leaderboard"], ["Scorecard", "Scorecard"], ["Live", "Live commentary"]]) {
    const button = buttons.find(item => item.textContent === label)!;
    act(() => button.click());
    expect(button.getAttribute("aria-pressed")).toBe("true");
    const selected = document.querySelector('[role="tab"][aria-selected="true"]')!;
    expect(selected.textContent).toBe(title);
    expect(document.getElementById(selected.getAttribute("aria-controls")!)!.hidden).toBe(false);
  }
  act(() => document.querySelectorAll<HTMLButtonElement>('[role="tab"]')[1].click());
  expect(document.querySelector('nav [aria-pressed="true"]')?.textContent).toBe("Chat");
});

function panel() {
  return document.querySelector<HTMLElement>('section[aria-labelledby="prediction-title"]')!;
}

function choose(bucket: string) {
  const radio = panel().querySelector<HTMLInputElement>(`input[value="${bucket}"]`)!;
  act(() => radio.click());
  expect(radio.checked).toBe(true);
}

function submitButton() {
  return panel().querySelector<HTMLButtonElement>('button[type="submit"]')!;
}

async function submit() {
  await act(async () => submitButton().click());
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", request);
  request.mockReset();
  sessionStorage.setItem("krikbuzz.token", token);
  root = createRoot(document.body);
});

afterEach(() => {
  act(() => root.unmount());
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

it("prompts guests to log in and enables predictions after login without a reload", async () => {
  sessionStorage.clear();
  render();
  expect(panel().textContent).toContain("Log in");
  expect(panel().querySelector("input")).toBeNull();
  expect(document.body.textContent).toContain("Demo match");
  expect(request).not.toHaveBeenCalled();
  act(() => document.querySelector<HTMLButtonElement>('section[aria-label="Account"] button')!.click());
  document.querySelector<HTMLInputElement>('[name="email"]')!.value = "fan@example.com";
  document.querySelector<HTMLInputElement>('[name="password"]')!.value = "password";
  request.mockResolvedValueOnce(Response.json({ token, user: { name: "Fan" } }));
  await act(async () => document.querySelector("form")!.requestSubmit());
  expect(panel().querySelectorAll("input")).toHaveLength(3);
});

it.each(["0-5", "6-10", "11+"])("submits %s exactly once for the empty new innings", async bucket => {
  render([ball(1, { innings: 2 })]);
  expect(panel().textContent).toContain("Over 1");
  expect(submitButton().disabled).toBe(true);
  choose(bucket);
  const payload = { innings: 3, over: 0, bucket };
  let resolve!: (response: Response) => void;
  request.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  await submit();
  expect(panel().textContent).toContain("Submitting");
  expect(submitButton().disabled).toBe(true);
  await submit();
  const [path, options] = request.mock.calls[0];
  expect(path).toBe("/api/matches/demo/predictions");
  expect(options?.method).toBe("POST");
  expect(new Headers(options?.headers).get("Authorization")).toBe("Bearer " + token);
  expect(JSON.parse(String(options?.body))).toEqual(payload);
  await act(async () => resolve(Response.json(payload, { status: 201 })));
  expect(panel().textContent).toContain("Prediction saved");
  expect(panel().textContent).toContain(bucket);
  render([ball(1)]);
  expect(panel().textContent).toContain("Over 2");
  expect(submitButton().disabled).toBe(true);
  expect(request).toHaveBeenCalledTimes(1);
});

it("uses cycle-relative labels while keeping distinct prediction identities", async () => {
  render([], 63);
  expect(panel().textContent).toContain("1st innings");
  expect(panel().textContent).not.toContain("Innings 63");
  choose("6-10");
  request.mockResolvedValueOnce(Response.json({}, { status: 201 }));
  await submit();
  expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({ innings: 63, over: 0, bucket: "6-10" });
  render([], 65);
  expect(panel().querySelectorAll("input")).toHaveLength(3);
  expect(panel().querySelector("input:checked")).toBeNull();
});

it.each(["wide", "no_ball"] as const)("skips an over started by a %s and keeps the target through its last ball", async extrasType => {
  const illegal = ball(1, { extrasType, isLegal: false, runsBat: 0, extrasRuns: 1 });
  render([illegal]);
  choose("6-10");
  const history = [illegal, ...Array.from({ length: 6 }, (_, i) => ball(i + 2, { over: 0, ballInOver: i + 1 }))];
  render(history);
  request.mockResolvedValueOnce(Response.json({ innings: 3, over: 1, bucket: "6-10" }, { status: 201 }));
  await submit();
  expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({ innings: 3, over: 1, bucket: "6-10" });
  render([...history, ball(8, { ballInOver: 1 })]);
  expect(panel().textContent).toContain("Over 3");
  expect(submitButton().disabled).toBe(true);
});

it("does not offer a 21st over and resets selection at the next innings", () => {
  const history = Array.from({ length: 114 }, (_, i) => ball(i + 1));
  render(history);
  choose("11+");
  render([...history, ball(115)]);
  expect(panel().querySelector("input")).toBeNull();
  expect(panel().querySelector("#prediction-title")).toBeTruthy();
  render([...history, ball(115)], 4);
  expect(panel().textContent).toContain("Over 1");
  expect(submitButton().disabled).toBe(true);
});

it("clears the saved choice on logout and leaves the next login unselected", async () => {
  render();
  choose("11+");
  request.mockResolvedValueOnce(Response.json({ innings: 3, over: 0, bucket: "11+" }, { status: 201 }));
  await submit();
  act(() => document.querySelector<HTMLButtonElement>('section[aria-label="Account"] button')!.click());
  expect(panel().textContent).toContain("Log in");
  expect(panel().textContent).not.toContain("11+");
  expect(sessionStorage.length).toBe(0);
  act(() => root.unmount());
  root = createRoot(document.body);
  sessionStorage.setItem("krikbuzz.token", token);
  render();
  expect(submitButton().disabled).toBe(true);
  expect(panel().querySelector("input:checked")).toBeNull();
});

it.each(["Prediction already submitted", "Over has already started"])("blocks further attempts after %s without guessing a choice", async error => {
  render();
  choose("11+");
  request.mockResolvedValueOnce(Response.json({ error }, { status: 409 }));
  await submit();
  expect(panel().textContent).toContain(error);
  expect(panel().textContent).not.toContain("11+");
  expect(panel().querySelector("input")).toBeNull();
  render();
  expect(panel().querySelector("input")).toBeNull();
  render([ball(1)]);
  expect(submitButton().disabled).toBe(true);
});

it.each([[400, "Invalid innings, over or bucket"], [403, "Forbidden"], [404, "Match not found"]] as const)(
  "shows the %i API error and keeps the match visible", async (status, error) => {
    render();
    choose("0-5");
    request.mockResolvedValueOnce(Response.json({ error }, { status }));
    await submit();
    expect(panel().querySelector('[role="alert"]')?.textContent).toContain(error);
    expect(document.body.textContent).toContain("Demo match");
    expect(sessionStorage.length).toBe(1);
  }
);

it("allows a retry after a network failure and pauses submission during reconnect", async () => {
  render();
  choose("6-10");
  request.mockRejectedValueOnce(new TypeError("Offline"));
  await submit();
  expect(panel().textContent).toContain("try again");
  render([], 3, "reconnecting");
  expect(submitButton().disabled).toBe(true);
  render();
  expect(submitButton().disabled).toBe(false);
});

it("clears an expired session and returns to the guest prompt", async () => {
  render();
  choose("0-5");
  request.mockResolvedValueOnce(Response.json({ error: "Authentication required" }, { status: 401 }));
  await submit();
  expect(sessionStorage.length).toBe(0);
  expect(document.body.textContent).toContain("Session expired");
  expect(panel().textContent).toContain("Log in");
});

it("keeps a late response tied to the submitted over, even as the target advances", async () => {
  render();
  choose("6-10");
  let resolve!: (response: Response) => void;
  request.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  await submit();
  render([ball(1)]);
  await act(async () => resolve(Response.json({ error: "Over has already started" }, { status: 409 })));
  expect(panel().textContent).toContain("Over has already started");
  expect(panel().textContent).toContain("Over 2");
  expect(submitButton().disabled).toBe(true);
  choose("0-5");
  expect(submitButton().disabled).toBe(false);
});
