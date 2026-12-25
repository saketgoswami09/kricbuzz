// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MatchCentre } from "../src/app/MatchCentre";
import { followDemo, type MatchState } from "../src/match/followDemo";

const token = "a".repeat(64);
const request = vi.fn<typeof fetch>();
const message = {
  id: "42", userId: "a", name: "Asha", text: "Great catch!", createdAt: "2026-01-01T00:00:00Z"
};
let root: Root;

function render(state: MatchState = { connection: "live", balls: [], leaderboard: [], chat: [] }) {
  root.render(<MatchCentre state={state} retry={() => {}} />);
}

function panel() {
  return document.querySelector<HTMLElement>('section[aria-labelledby="chat-title"]')!;
}

function draft() {
  return panel().querySelector("textarea")!;
}

function type(text: string) {
  act(() => {
    const input = draft();
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function sendButton() {
  return panel().querySelector<HTMLButtonElement>('button[type="submit"]')!;
}

async function send() {
  await act(async () => sendButton().click());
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

it("prompts guests to log in and still shows live messages and the history notice", () => {
  sessionStorage.clear();
  act(() => render());
  expect(panel().textContent).toContain("Earlier messages aren’t shown.");
  act(() => render({ connection: "live", balls: [], leaderboard: [], chat: [message] }));
  expect(panel().textContent).toContain("Log in");
  expect(panel().textContent).toContain(message.text);
  expect(panel().querySelector("form")).toBeNull();
  expect(request).not.toHaveBeenCalled();
});

it("shows labeled sample messages only until live chat arrives", () => {
  act(() => render());
  expect(panel().textContent).toContain("Sample conversation");
  expect(panel().textContent).toContain("Shivank");
  act(() => render({ connection: "live", balls: [], leaderboard: [], chat: [message] }));
  expect(panel().textContent).not.toContain("Sample conversation");
  expect(panel().textContent).toContain(message.text);
});

it("presents live messages in a themed timeline with their author and timestamp", () => {
  act(() => render({ connection: "live", balls: [], leaderboard: [], chat: [message] }));
  expect(panel().classList.contains("chat-panel")).toBe(true);
  const entry = panel().querySelector(".chat-message")!;
  expect(entry.textContent).toContain(message.name);
  expect(entry.querySelector("time")?.dateTime).toBe(message.createdAt);
  expect(entry.querySelector(".chat-message-text")?.textContent).toBe(message.text);
});

it("places a compact composer below messages ordered from oldest to newest", () => {
  const next = { ...message, id: "43", name: "Shivank", text: "Nice shot!" };
  act(() => render({ connection: "live", balls: [], leaderboard: [], chat: [message, next] }));
  const entries = panel().querySelectorAll("li");
  expect(entries[0].textContent).toContain(message.text);
  expect(entries[1].textContent).toContain(next.text);
  expect(entries[1].compareDocumentPosition(draft()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(draft().rows).toBe(1);
});

it("counts trimmed code points and accepts exactly 500 supplementary characters", async () => {
  act(() => render());
  expect(panel().textContent).toContain("500 characters remaining");
  expect(sendButton().disabled).toBe(true);
  type("  \n ");
  expect(sendButton().disabled).toBe(true);
  type(" 🏏e\u0301 ");
  expect(panel().textContent).toContain("497 characters remaining");
  const text = "🏏".repeat(500);
  type(text + "!");
  expect(panel().textContent).toContain("1 character over");
  expect(sendButton().disabled).toBe(true);
  await send();
  expect(request).not.toHaveBeenCalled();
  type("  " + text + "  ");
  expect(panel().textContent).toContain("0 characters remaining");
  request.mockResolvedValueOnce(new Response(null, { status: 201 }));
  await send();
  expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({ text });
});

it.each(["bad\0text", "\uD800"])("blocks invalid characters before submitting", text => {
  act(() => render());
  type(text);
  expect(sendButton().disabled).toBe(true);
  expect(panel().textContent).toContain("Unsupported character");
});

it("sends a single authenticated request, clears the draft on empty 201 and waits for live delivery", async () => {
  act(() => render());
  type("  Great catch!  ");
  let resolve!: (response: Response) => void;
  request.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  await send();
  expect(sendButton().disabled).toBe(true);
  expect(panel().textContent).toContain("Sending");
  await send();
  expect(request).toHaveBeenCalledTimes(1);
  const [url, options] = request.mock.calls[0];
  expect(url).toBe("/api/matches/demo/chat");
  expect(options?.method).toBe("POST");
  expect(new Headers(options?.headers).get("Authorization")).toBe("Bearer " + token);
  expect(JSON.parse(String(options?.body))).toEqual({ text: message.text });
  await act(async () => resolve(new Response(null, { status: 201 })));
  expect(draft().value).toBe("");
  expect(panel().textContent).toContain("Message sent");
  expect(panel().querySelector("li")).toBeNull();
});

it.each([
  [422, "rejected"], [429, "five messages"], [503, "temporarily unavailable"], [403, "fan account"]
] as const)("explains HTTP %i and keeps the draft without publishing it", async (status, reason) => {
  act(() => render());
  type("My message");
  request.mockResolvedValueOnce(new Response(null, { status }));
  await send();
  expect(panel().querySelector('[role="alert"]')?.textContent).toContain(reason);
  expect(draft().value).toBe("My message");
  expect(panel().querySelector("li")).toBeNull();
  expect(sessionStorage.length).toBe(1);
  type("Revised message");
  expect(panel().querySelector('[role="alert"]')).toBeNull();
});

it("clears an expired session and returns to the guest prompt", async () => {
  act(() => render());
  type("Hi");
  request.mockResolvedValueOnce(new Response(null, { status: 401 }));
  await send();
  expect(sessionStorage.length).toBe(0);
  expect(document.body.textContent).toContain("Session expired");
  expect(panel().textContent).toContain("Log in");
  expect(panel().querySelector("textarea")).toBeNull();
});

it("renders a live event before the POST completes once per ID, even for identical text", async () => {
  class Socket {
    onopen?: () => void;
    onmessage?: (event: MessageEvent) => void;
    constructor() { socket = this; }
    close() {}
  }
  let socket!: Socket;
  vi.stubGlobal("WebSocket", Socket);
  request.mockResolvedValueOnce(Response.json({ balls: [] }))
    .mockResolvedValueOnce(Response.json([{ id: "demo", currentInnings: 1 }]))
    .mockResolvedValueOnce(Response.json([]));
  let stop!: () => void;
  await act(async () => { stop = followDemo(render); });
  try {
    act(() => socket.onopen?.());
    type(message.text);
    let resolve!: (response: Response) => void;
    request.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    await send();
    function receive(id: string) {
      const data = JSON.stringify({ type: "chat", message: { ...message, id } });
      act(() => socket.onmessage?.(new MessageEvent("message", { data })));
    }
    receive("42");
    expect(panel().querySelector("li")?.textContent).toContain(message.text);
    await act(async () => resolve(new Response(null, { status: 201 })));
    receive("42");
    expect(panel().querySelectorAll("li")).toHaveLength(1);
    receive("43");
    expect(panel().querySelectorAll("li")).toHaveLength(2);
  } finally {
    stop();
  }
});
