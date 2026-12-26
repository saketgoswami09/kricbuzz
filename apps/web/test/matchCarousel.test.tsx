// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { MatchCentre } from "../src/app/MatchCentre";

it("keeps the live card and details pinned through fixture navigation and reconnects", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  function render(connection: "live" | "reconnecting") {
    act(() => root.render(<MatchCentre retry={() => {}} state={{
      connection, balls: [], leaderboard: [], chat: []
    }} />));
  }
  const click = (label: string) => act(() => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click());
  const selected = () => host.querySelector('[aria-label="Match cards"] [aria-current="true"]');
  const fixture = () => host.querySelector('[aria-label="Sample matches"] article:not([aria-hidden])')?.textContent;
  try {
    render("live");
    const pinned = selected();
    const samples = host.querySelector<HTMLDetailsElement>("details.sample-fixtures")!;
    expect(samples).toBeTruthy();
    expect(samples.open).toBe(false);
    expect(samples.querySelector("summary")?.textContent).toContain("Sample fixtures");
    expect(host.querySelector('[aria-label="Sample forecast"]')).toBeNull();
    expect(host.querySelector(".match-intro")?.textContent).toContain("Demo match");
    expect(pinned?.getAttribute("aria-labelledby")).toBe("match-title");
    expect(fixture()).toContain("Bengaluru");
    click("Match details");
    const seen = new Set<string | undefined>();
    for (let i = 0; i < 6; i++) {
      seen.add(fixture());
      const card = samples.querySelector("article:not([aria-hidden])")!;
      expect(card.textContent).toContain("India vs ");
      expect(card.querySelectorAll("img[data-flag]")).toHaveLength(2);
      expect(card.querySelector("img[data-flag=IND]")).toBeTruthy();
      click("Next match");
      expect(selected()).toBe(pinned);
    }
    expect(seen.size).toBe(6);
    expect([...seen].join(" ")).toContain("India vs Pakistan");
    expect(fixture()).toContain("Bengaluru");
    click("Previous match");
    expect(fixture()).not.toContain("Bengaluru");
    const arrow = host.querySelector('[aria-label="Next match"]')!;
    act(() => { arrow.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
    expect(fixture()).toContain("Bengaluru");
    render("reconnecting");
    expect(selected()).toBe(pinned);
    expect(pinned?.textContent).toContain("Reconnecting");
    expect(pinned?.textContent).toContain("India");
    expect(host.querySelector('[aria-label="Match details"][aria-expanded="true"]')).toBeTruthy();
    expect(host.querySelector('[aria-label="Latest ball"]')?.closest("[hidden]")).toBeNull();
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
