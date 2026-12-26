// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { MatchCentre } from "../src/app/MatchCentre";

const request = vi.fn<typeof fetch>();
let root: Root;
let ask: HTMLButtonElement;
let panel: HTMLDialogElement;
let close: HTMLButtonElement;
let input: HTMLTextAreaElement;
let submit: HTMLButtonElement;

// jsdom lacks the native dialog methods. React listens for close on the dialog.
beforeAll(() => {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    } }
  });
});

afterAll(() => {
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", request.mockReset());
  sessionStorage.clear();
  root = createRoot(document.body);
  act(() => root.render(<MatchCentre state={{ connection: "live", balls: [], leaderboard: [], chat: [] }}
    retry={() => {}} />));
  ask = document.querySelector<HTMLButtonElement>('header button[aria-controls="match-questions"]')!;
  expect(ask.textContent).toBe("Ask match");
  expect(ask.getAttribute("aria-haspopup")).toBe("dialog");
  expect(ask.getAttribute("aria-expanded")).toBe("false");
  expect(document.getElementById("match-questions")).toBeNull();
  act(() => ask.click());
  expect(ask.getAttribute("aria-expanded")).toBe("true");
  panel = document.querySelector<HTMLDialogElement>("dialog#match-questions")!;
  expect(panel.open).toBe(true);
  close = panel.querySelector('button[aria-label="Close Ask match"]')!;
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

it("opens a labelled dialog and returns focus to the header on close", async () => {
  expect(panel.parentElement).toBe(document.body);
  expect(document.getElementById(panel.getAttribute("aria-labelledby")!)?.textContent).toBe("Ask match");
  // jsdom does not move focus into a modal, so start from the question field.
  input.focus();
  expect(document.activeElement).toBe(input);
  act(() => close.click());
  expect(document.getElementById("match-questions")).toBeNull();
  expect(ask.getAttribute("aria-expanded")).toBe("false");
  await new Promise(requestAnimationFrame);
  expect(document.activeElement).toBe(ask);
});

it("posts a trimmed guest question once and shows loading until the answer arrives", async () => {
  let resolve!: (value: Response) => void;
  request.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  type("  How many wickets have fallen?  ");
  act(() => submit.click());
  expect(panel.querySelector('[role="status"]')?.textContent).toMatch(/asking/i);
  expect(submit.disabled).toBe(true);
  expect(input.readOnly).toBe(true);
  const suggestions = panel.querySelectorAll<HTMLButtonElement>('[role="group"] button');
  expect(suggestions).toHaveLength(4);
  for (const suggestion of suggestions) expect(suggestion.disabled).toBe(true);
  expect(close.disabled).toBe(false);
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
  expect(input.readOnly).toBe(false);
  for (const suggestion of suggestions) expect(suggestion.disabled).toBe(false);
});

it.each(["What's the current score?", "What is the run rate?", "Who faced the last ball?", "Who is the top scorer?"])(
  "asks the suggested question %s in one click", async question => {
    request.mockResolvedValueOnce(Response.json({ answer: "Server answer" }));
    const example = [...panel.querySelectorAll<HTMLButtonElement>('[role="group"] button')]
      .find(button => button.textContent === question);
    await act(async () => example!.click());
    expect(request).toHaveBeenCalledTimes(1);
    expect(input.value).toBe(question);
    expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({ question });
    expect(panel.textContent).toContain("Server answer");
  });

it("displays a refusal as an answer and clears it on edit", async () => {
  const answer = "I can't answer that from the stored match data.";
  request.mockResolvedValueOnce(Response.json({ answer }));
  type("Who will win?");
  await act(async () => submit.click());
  expect(panel.querySelector('[role="status"] p')?.textContent).toBe(answer);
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
