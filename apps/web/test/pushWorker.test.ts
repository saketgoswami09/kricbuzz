import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

it("tags a wicket by match and sequence and opens only the matching local URL", async () => {
  const events: Record<string, (event: unknown) => void> = {};
  const showNotification = vi.fn();
  const openWindow = vi.fn();
  const self = {
    registration: { showNotification }, location: { origin: "https://example.test" },
    clients: { matchAll: async () => [], openWindow },
    addEventListener(name: string, handler: (event: unknown) => void) { events[name] = handler; }
  };
  runInNewContext(readFileSync(new URL("../public/wickets.js", import.meta.url), "utf8"), { self, URL });
  const data = { seq: 52, matchId: "demo", body: "8.4 · B to A · caught" };
  let done: Promise<void> | undefined;
  const waitUntil = (p: Promise<void>) => { done = p; };
  events.push({ data: { json: () => data }, waitUntil });
  await done;
  const [title, options] = showNotification.mock.calls[0];
  expect(title).toMatch(/wicket/i);
  expect(options).toMatchObject({ tag: "wicket-demo-52", body: data.body });
  events.notificationclick({ notification: { close: vi.fn(), data: options.data }, waitUntil });
  await done;
  expect(openWindow).toHaveBeenCalledWith("https://example.test/?match=demo");
});
