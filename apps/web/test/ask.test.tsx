// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MatchCentre } from "../src/app/MatchCentre";

const request = vi.fn<typeof fetch>();
let root: Root;
let panel: HTMLElement;
let input: HTMLTextAreaElement;
let submit: HTMLButtonElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", request.mockReset());
  sessionStorage.clear();
  root = createRoot(document.body);
  act(() => root.render(<MatchCentre state={{ connection: "live", balls: [], leaderboard: [], chat: [] }}
    retry={() => {}} />));
  const ask = document.querySelector<HTMLButtonElement>('main button[aria-controls="match-questions"]')!;
  expect(ask.textContent).toBe("Ask the match");
  expect(ask.getAttribute("aria-expanded")).toBe("false");
  expect(document.getElementById("match-questions")!.hidden).toBe(true);
  act(() => ask.click());
  expect(ask.getAttribute("aria-expanded")).toBe("true");
  panel = document.querySelector<HTMLElement>('section[aria-labelledby="ask-title"]')!;
  expect(panel.closest("[hidden]")).toBeNull();
  input = panel.querySelector("textarea")!;
  submit = panel.querySelector('button[type="submit"]')!;
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

function type(value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

it("posts a trimmed guest question once and shows loading until the answer arrives", async () => {
  let resolve!: (value: Response) => void;
  request.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  type("  How many wickets have fallen?  ");
  act(() => submit.click());
  expect(panel.querySelector('[role="status"]')?.textContent).toMatch(/asking/i);
  expect(submit.disabled).toBe(true);
  expect(panel.querySelector('button[type="button"]:enabled')).toBeNull();
  act(() => panel.querySelector("form")!.requestSubmit());
  expect(request).toHaveBeenCalledTimes(1);
  const [url, options] = request.mock.calls[0];
  expect(url).toBe("/api/matches/demo/ask");
  expect(options?.method).toBe("POST");
  expect(new Headers(options?.headers).has("Authorization")).toBe(false);
  expect(new Headers(options?.headers).get("Content-Type")).toBe("application/json");
  expect(JSON.parse(String(options?.body))).toEqual({ question: "How many wickets have fallen?" });
  await act(async () => resolve(Response.json({ answer: "Two wickets have fallen." })));
  expect(panel.textContent).toContain("Two wickets have fallen.");
  expect(submit.disabled).toBe(false);
});

it.each(["What's the current score?", "What is the run rate?", "Who bowled the last ball?", "Who is the top scorer?"])(
  "asks the documented example %s in one click", async question => {
    request.mockResolvedValueOnce(Response.json({ answer: "Server answer" }));
    const example = [...panel.querySelectorAll("button")].find(button => button.textContent === question);
    await act(async () => example!.click());
    expect(input.value).toBe(question);
    expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({ question });
    expect(panel.textContent).toContain("Server answer");
  });

it("displays a refusal as an answer and clears it on edit", async () => {
  const answer = "I can't answer that from the stored match data.";
  request.mockResolvedValueOnce(Response.json({ answer }));
  type("Who will win?");
  await act(async () => submit.click());
  expect(panel.querySelector('[role="status"]')?.textContent).toBe(answer);
  type("Another question");
  expect(panel.textContent).not.toContain(answer);
});

it.each(["   ", "a".repeat(501)])("rejects invalid length before posting (%#)", value => {
  type(value);
  act(() => submit.click());
  expect(panel.querySelector('[role="alert"]')?.textContent).toMatch(/question|500/i);
  expect(request).not.toHaveBeenCalled();
});

it.each(["network", "server", "invalid response"])("keeps the draft for retry after a %s error", async kind => {
  if (kind === "network") request.mockRejectedValueOnce(new TypeError("offline"));
  else request.mockResolvedValueOnce(kind === "server" ? new Response(null, { status: 503 }) : Response.json({}));
  type("What is the run rate?");
  await act(async () => submit.click());
  expect(panel.querySelector('[role="alert"]')?.textContent).toMatch(kind === "network" ? /connection/i : /server/i);
  expect(input.value).toBe("What is the run rate?");
  request.mockResolvedValueOnce(Response.json({ answer: "Recovered" }));
  await act(async () => submit.click());
  expect(panel.textContent).toContain("Recovered");
  expect(panel.querySelector('[role="alert"]')).toBeNull();
});
