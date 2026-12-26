// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CricketAbout } from "../src/features/about/CricketAbout";
import { MatchCentre } from "../src/app/MatchCentre";
import * as images from "../src/assets/images";
import { StoryCard } from "../src/features/about/StoryCard";
import { sampleStories } from "../src/features/about/sampleStories";

let root: Root;
const login = vi.fn();
const chat = vi.fn();
const predictions = vi.fn();

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  login.mockReset(); chat.mockReset(); predictions.mockReset();
  // jsdom does not implement the browser's native dialog methods.
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true,
    value: function (this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true,
    value: function (this: HTMLDialogElement) { this.removeAttribute("open"); } });
  root = createRoot(document.body);
});
afterEach(() => {
  act(() => root.unmount());
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  vi.unstubAllGlobals();
});

function render(signedIn = false) {
  act(() => root.render(<CricketAbout signedIn={signedIn} login={login} openChat={chat} openPredictions={predictions} />));
}
function click(label: string) {
  const button = [...document.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.trim() === label)!;
  expect(button).toBeTruthy();
  act(() => button.click());
}

it("shows the international sample schedule separately from the live match", () => {
  const html = renderToStaticMarkup(<MatchCentre retry={() => {}} state={{ connection: "live", balls: [], chat: [], leaderboard: [] }} />);
  expect(html.indexOf('id="cricket-about-title"')).toBeGreaterThan(html.indexOf('id="ask-title"'));
  expect(html).toContain("About Krikbuzz Live");
  expect(html).toContain("India vs Australia");
  expect(html).toContain("Sample editorial");
  expect(html).toContain("Sample fixtures");
  const schedule = html.split('id="sample-schedule-title"')[1];
  expect(schedule).toContain("Pakistan");
  expect(schedule).toContain("New Zealand");
  expect(schedule.match(/data-flag="IND"/g)).toHaveLength(3);
  expect(html).not.toMatch(/Mumbai Mariners|Delhi Falcons|Lorem ipsum/);
});

it("uses a supplied photo for its story and keeps the other illustrations available", () => {
  const lookup = vi.spyOn(images, "imageFor").mockImplementation(
    name => name === "middle-overs" ? "/middle-overs.jpg" : undefined
  );
  try {
    const renderStory = (index: number) => renderToStaticMarkup(
      <StoryCard story={sampleStories[index]} variant="compact" open={() => {}} />
    );
    expect(renderStory(1)).toContain('src="/middle-overs.jpg"');
    expect(renderStory(2)).not.toContain('src="/middle-overs.jpg"');
  } finally {
    lookup.mockRestore();
  }
});

it("connects community and prediction prompts to existing flows", () => {
  render();
  click("Log in to join");
  expect(login).toHaveBeenCalledOnce();
  click("Open live predictions");
  expect(predictions).toHaveBeenCalledOnce();
  render(true);
  click("Open live chat");
  expect(chat).toHaveBeenCalledOnce();
});

it("opens a complete sample article and dismisses it without network requests", () => {
  const request = vi.fn(); vi.stubGlobal("fetch", request);
  render();
  act(() => document.querySelector<HTMLButtonElement>('[aria-label^="Read sample story:"]')!.click());
  const dialog = document.querySelector<HTMLDialogElement>("dialog")!;
  expect(dialog).toBeTruthy();
  expect(dialog.open).toBe(true);
  expect(dialog.getAttribute("aria-labelledby")).toBe("sample-story-title");
  expect(dialog.textContent).toContain("Sample editorial");
  expect(dialog.querySelectorAll("article p").length).toBeGreaterThan(1);
  click("Close story");
  expect(document.querySelector("dialog")).toBeNull();
  expect(request).not.toHaveBeenCalled();
});
