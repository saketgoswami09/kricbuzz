import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MatchCentre } from "../src/MatchCentre";
import type { MatchState } from "../src/followDemo";
import type { Ball } from "../src/match";

const delivery: Ball = {
  id: 1, matchId: "demo", seq: 1, innings: 1, over: 0, ballInOver: 1,
  batter: "Demo Batter 1", bowler: "Demo Bowler 1", runsBat: 4, extrasRuns: 0,
  extrasType: "none", isLegal: true, isWicket: false, wicketType: null,
  createdAt: "2026-01-01T00:00:00Z"
};

function render(connection: MatchState["connection"], balls: Ball[] = []) {
  return renderToStaticMarkup(<MatchCentre state={{ connection, balls }} retry={() => {}} />);
}

describe("match centre", () => {
  it("distinguishes loading, failure and an empty connected match", () => {
    expect(render("loading")).toContain("Loading match");
    expect(render("error")).toContain("Try again");
    expect(render("live")).toContain("Waiting for the first ball");
  });

  it.each(["disconnected", "reconnecting"] as const)("keeps the last score and feed while %s", status => {
    const html = render(status, [delivery]);
    expect(html.toLowerCase()).toContain(status);
    expect(html).toContain("4/0");
    expect(html).toContain("0.1");
    expect(html).toContain("Demo Bowler 1");
  });

  it("separates illegal deliveries with repeated ball labels and shows newest first", () => {
    const html = render("live", [
      { ...delivery, isLegal: false, runsBat: 0, extrasType: "wide", extrasRuns: 1 },
      { ...delivery, id: 2, seq: 2 }
    ]);
    expect(html).toContain("5/0");
    expect(html).toContain("Wide");
    expect(html).toContain("#1");
    expect(html).toContain("#2");
    expect(html.indexOf("#2")).toBeLessThan(html.indexOf("#1"));
  });

  it("shows an innings boundary when a previous innings appears in the feed", () => {
    const html = render("live", [delivery, { ...delivery, seq: 2, id: 2, innings: 2 }]);
    expect(html).toContain("2nd innings");
    expect(html).toContain("1st innings");
  });

  it("labels later innings with their actual number", () => {
    expect(render("live", [{ ...delivery, innings: 3 }])).toContain("3rd innings");
    expect(render("live", [{ ...delivery, innings: 11 }])).toContain("11th innings");
  });
});
