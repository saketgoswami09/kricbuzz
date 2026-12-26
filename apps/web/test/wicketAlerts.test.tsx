// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { WicketAlerts } from "../src/features/alerts/WicketAlerts";

const host = document.createElement("div");
const button = () => host.querySelector("button")!;
const setup = async (permission: NotificationPermission) => {
  const root = createRoot(host);
  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/device", keys: {}, unsubscribe: vi.fn() };
  let current: typeof sub | null = null;
  const manager = { getSubscription: vi.fn(async () => current), subscribe: vi.fn(async () => current = sub) };
  const registration = { pushManager: manager };
  const ask = vi.fn(async () => permission);
  const http = vi.fn(async (_url: string, _init?: RequestInit) => ({
    ok: true, json: async () => ({ publicKey: "AQID" })
  }));
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("Notification", { permission: "default", requestPermission: ask });
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("fetch", http);
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: {
    ready: Promise.resolve(registration), register: async () => registration,
    getRegistration: async () => registration
  } });
  await act(async () => root.render(<WicketAlerts />));
  return { root, ask, http, manager };
};
afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "serviceWorker");
  localStorage.clear();
});
it("requests permission only on click and toggles match alerts", async () => {
  const { root, ask, http, manager } = await setup("granted");
  expect(ask).not.toHaveBeenCalled();
  await act(async () => button().click());
  expect(manager.subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
  expect(http).toHaveBeenCalledWith("/api/matches/demo/push", expect.objectContaining({ method: "POST" }));
  expect(button().getAttribute("aria-pressed")).toBe("true");
  await act(async () => button().click());
  expect(http).toHaveBeenCalledWith("/api/matches/demo/push", expect.objectContaining({ method: "DELETE" }));
  expect(button().getAttribute("aria-pressed")).toBe("false");
  await act(async () => root.unmount());
});
it("handles denial without saving a subscription", async () => {
  const { root, manager } = await setup("denied");
  await act(async () => button().click());
  expect(manager.subscribe).not.toHaveBeenCalled();
  expect(host.textContent).toMatch(/settings/i);
  await act(async () => root.unmount());
});
