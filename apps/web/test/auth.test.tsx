// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MatchCentre } from "../src/app/MatchCentre";
import { authenticatedPost } from "../src/features/account/auth";
import { followDemo } from "../src/match/followDemo";

const account = {
  token: "a".repeat(64),
  user: { id: "1", name: "Asha", email: "asha@example.com", role: "fan" }
};
const password = "  secret pass  ";
const request = vi.fn<typeof fetch>();
let root: Root;

function deferResponse() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>(done => { resolve = done; });
  request.mockReturnValueOnce(promise);
  return resolve;
}

function render() {
  root = createRoot(document.body);
  act(() => root.render(<MatchCentre
    state={{ connection: "live", balls: [], leaderboard: [], chat: [] }}
    retry={() => {}}
  />));
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", request);
  request.mockReset();
  render();
});

afterEach(() => {
  act(() => root.unmount());
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

function click(label: string) {
  const button = [...document.querySelectorAll("button")].find(item => item.textContent === label);
  expect(button, label).toBeDefined();
  act(() => button!.click());
}

it.each(["prediction", "chat"])("opens login directly from the guest %s panel", id => {
  click(id === "prediction" ? "Leaderboard" : "Live chat");
  const button = document.querySelector<HTMLButtonElement>(`section[aria-labelledby="${id}-title"] button`);
  button!.focus();
  act(() => button!.click());
  expect(document.querySelector("dialog #auth-form")).toBeTruthy();
  click("Cancel");
  expect(document.activeElement).toBe(button);
  expect(document.querySelector("#auth-form")).toBeNull();
});

it("returns keyboard focus to signup on cancel", () => {
  click("Sign up");
  click("Cancel");
  expect(document.activeElement?.textContent).toBe("Sign up");
});

function fill(name: string, value: string) {
  document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!.value = value;
}

async function submit() {
  fill("email", account.user.email);
  fill("password", password);
  await act(async () => document.querySelector<HTMLFormElement>("#auth-form")!.requestSubmit());
}

function expectCredentials(action: string, body: object) {
  const [url, options] = request.mock.calls[0];
  expect(url).toBe("/api/auth/" + action);
  expect(options?.method).toBe("POST");
  expect(new Headers(options?.headers).has("Authorization")).toBe(false);
  expect(JSON.parse(String(options?.body))).toEqual(body);
}

it("signs up with a name and stores only the token in this tab", async () => {
  expect(document.body.textContent).toContain("Demo match");
  click("Sign up");
  fill("name", " Asha ");
  request.mockResolvedValueOnce(Response.json(account, { status: 201 }));
  await submit();
  expectCredentials("signup", { name: "Asha", email: account.user.email, password });
  expect(document.body.textContent).toContain("Signed in as Asha");
  expect(Object.values(sessionStorage)).toEqual([account.token]);
  expect(localStorage.length).toBe(0);
  expect(document.querySelector("#auth-form")).toBeNull();
});

it("logs in without a name, restores the session and logs out", async () => {
  click("Log in");
  expect(document.querySelector('[name="name"]')).toBeNull();
  request.mockResolvedValueOnce(Response.json(account));
  await submit();
  expectCredentials("login", { email: account.user.email, password });
  act(() => root.unmount());
  render();
  expect(document.body.textContent).toContain("Signed in");
  expect(document.body.textContent).not.toContain("Asha");
  click("Log out");
  expect(sessionStorage.length).toBe(0);
  await expect(authenticatedPost("/api/matches/demo/chat", { text: "Hello" })).rejects.toThrow("log in");
  expect(request).toHaveBeenCalledTimes(1);
  expect(document.body.textContent).toContain("Log in");
  expect(document.body.textContent).toContain("Demo match");
});

it("keeps public match requests and the socket free of session credentials", async () => {
  click("Log in");
  request.mockResolvedValueOnce(Response.json(account));
  await submit();
  const urls: string[] = [];
  vi.stubGlobal("WebSocket", class {
    constructor(url: URL) { urls.push(url.search); }
    close() {}
  });
  request.mockResolvedValueOnce(Response.json({ balls: [] }))
    .mockResolvedValueOnce(Response.json([{ id: "demo", currentInnings: 1 }]))
    .mockResolvedValueOnce(Response.json([]));
  const stop = followDemo(() => {});
  try {
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(4));
    for (const [, options] of request.mock.calls.slice(1)) {
      expect(new Headers(options?.headers).has("Authorization")).toBe(false);
    }
    expect(urls).toEqual(["?matchId=demo&since=0"]);
  } finally {
    stop();
  }
});

it("shows a failed login and allows retry without retaining the password", async () => {
  click("Log in");
  request.mockResolvedValueOnce(Response.json({ error: "Invalid email or password" }, { status: 401 }));
  await submit();
  expect(document.querySelector('[role="alert"]')?.textContent).toContain("Invalid email or password");
  expect(sessionStorage.length).toBe(0);
  expect(document.querySelector<HTMLInputElement>('[name="password"]')!.value).toBe("");
  request.mockResolvedValueOnce(Response.json(account));
  await submit();
  expect(document.body.textContent).toContain("Signed in as Asha");
});

it("validates signup and prevents duplicate submissions while pending", async () => {
  click("Sign up");
  fill("name", " ");
  await submit();
  expect(request).not.toHaveBeenCalled();
  expect(document.querySelector('[role="alert"]')?.textContent).toContain("name");
  fill("name", "Asha");
  const resolve = deferResponse();
  await submit();
  expect(document.querySelector("button[type=submit]:disabled")).toBeTruthy();
  expect(document.body.textContent).toContain("Creating account");
  await submit();
  expect(request).toHaveBeenCalledTimes(1);
  await act(async () => resolve(Response.json({ error: "Email already registered" }, { status: 409 })));
  expect(document.querySelector('[role="alert"]')?.textContent).toContain("Email already registered");
});

it("discards a pending login when the user switches forms", async () => {
  click("Log in");
  const resolve = deferResponse();
  await submit();
  click("Sign up");
  await act(async () => resolve(Response.json(account)));
  expect(sessionStorage.length).toBe(0);
  expect(document.querySelector('[name="name"]')).toBeTruthy();
});

it("allows cancellation while a request is pending", async () => {
  click("Log in");
  const resolve = deferResponse();
  await submit();
  expect(document.querySelector("dialog #auth-form")).toBeTruthy();
  click("Cancel");
  expect(document.querySelector("#auth-form")).toBeNull();
  await act(async () => resolve(Response.json(account)));
  expect(sessionStorage.length).toBe(0);
});

it("reports a network failure and leaves the match accessible", async () => {
  click("Log in");
  request.mockRejectedValueOnce(new TypeError("Offline"));
  await submit();
  expect(document.querySelector('[role="alert"]')?.textContent).toContain("Check your connection");
  expect(document.querySelector("dialog #auth-form")).toBeTruthy();
  click("Cancel");
  expect(document.body.textContent).toContain("Demo match");
  expect(sessionStorage.length).toBe(0);
});

it("uses Bearer only for a protected request and clears an expired session on 401", async () => {
  click("Log in");
  request.mockResolvedValueOnce(Response.json(account));
  await submit();
  request.mockResolvedValueOnce(new Response(null, { status: 403 }));
  await authenticatedPost("/api/matches/demo/chat", { text: "Hello" });
  expect(new Headers(request.mock.calls[1][1]?.headers).get("Authorization")).toBe("Bearer " + account.token);
  expect(sessionStorage.length).toBe(1);
  request.mockResolvedValueOnce(new Response(null, { status: 401 }));
  await act(async () => { await authenticatedPost("/api/matches/demo/chat", { text: "Hello" }); });
  expect(sessionStorage.length).toBe(0);
  expect(document.querySelector('[role="alert"]')?.textContent).toContain("Session expired");
  expect(document.body.textContent).toContain("Log in");
  expect(document.body.textContent).toContain("Demo match");
});

it("ignores a late 401 from a previous session", async () => {
  click("Log in");
  request.mockResolvedValueOnce(Response.json(account));
  await submit();
  const resolve = deferResponse();
  const previous = authenticatedPost("/api/matches/demo/chat", { text: "Hello" });
  click("Log out");
  click("Log in");
  request.mockResolvedValueOnce(Response.json({ ...account, token: "b".repeat(64) }));
  await submit();
  await act(async () => {
    resolve(new Response(null, { status: 401 }));
    await previous;
  });
  expect(Object.values(sessionStorage)).toEqual(["b".repeat(64)]);
  expect(document.body.textContent).toContain("Signed in as Asha");
});
