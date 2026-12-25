import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MatchCentre } from "../src/app/MatchCentre";
import type { MatchState } from "../src/match/followDemo";
import type { Ball } from "../src/match/match";

const delivery: Ball = {
  id: 1, matchId: "demo", seq: 1, innings: 1, over: 0, ballInOver: 1,
  nonStriker: null, freeHit: false,
  batter: "Demo Batter 1", bowler: "Demo Bowler 1", runsBat: 4, extrasRuns: 0,
  extrasType: "none", isLegal: true, isWicket: false, wicketType: null,
  createdAt: "2026-01-01T00:00:00Z"
};

function render(connection: MatchState["connection"], balls: Ball[] = [], panels: Partial<MatchState> = {}) {
  const state: MatchState = { connection, balls, leaderboard: "loading", chat: [], ...panels };
  return renderToStaticMarkup(<MatchCentre state={state} retry={() => {}} />);
}

describe("match centre", () => {
  it("puts the live score first, ahead of the sample fixtures and results", () => {
    const html = render("live", [delivery]);
    expect(html).toContain('aria-label="Match cards"');
    expect(html).toContain("Bangalore");
    expect(html).toContain("Kennington Oval");
    expect(html.indexOf("Demo match")).toBeLessThan(html.indexOf("Bangalore"));
    expect(html.indexOf("Demo match")).toBeLessThan(html.indexOf("Kennington Oval"));
    expect(html).toContain("England won the match");
    expect(html).toContain("Sample fixture");
    expect(html).toContain("Sample result");
    expect(html).toContain("4/0");
  });
  it("labels a free hit and shows the facing batter and partner in the live feed", () => {
    const html = render("live", [{ ...delivery, batter: "Rohan Shah", nonStriker: "Aarav Mehta", freeHit: true }]);
    expect(html).toContain("Free hit");
    expect(html).toContain("Demo Bowler 1 to Rohan Shah");
    expect(html).toContain("Aarav Mehta");
    expect(render("live", [delivery])).not.toContain("Free hit");
  });
  it("shows both scores and the chase equation, then the result until the next opening ball", () => {
    const chase = { ...delivery, id: 2, seq: 2, innings: 2, runsBat: 2 };
    const live = render("live", [delivery, chase]);
    expect(live).toContain("Mumbai Mariners");
    expect(live).toContain("Delhi Falcons");
    expect(live).toContain("Target 5");
    expect(live).toContain("Need 3 runs in 119 balls");
    expect(live).toContain("RRR 0.15");
    expect(live).not.toContain("won by");
    const winning = { ...chase, id: 3, seq: 3, runsBat: 4 };
    const completed = render("live", [delivery, chase, winning]);
    expect(completed).toContain("Won by 10 wickets");
    expect(completed).toContain("6/0");
    expect(completed).toContain("4/0");
    expect(render("live", [delivery, chase, winning, { ...delivery, id: 4, seq: 4, innings: 3 }]))
      .not.toContain("won by");
  });

  it("shows a tie on the last legal delivery after a reload", () => {
    const chase = Array.from({ length: 120 }, (_, i) => ({
      ...delivery, seq: i + 2, innings: 2, runsBat: i === 0 ? 4 : 0
    }));
    expect(render("live", [delivery, ...chase], { initialInnings: 3 })).toContain("Match tied");
  });

  it("shows leaderboard loading, empty and failure states independently of the score", () => {
    expect(render("live")).toContain("Loading leaderboard");
    expect(render("live", [], { leaderboard: [] })).toContain("No scored predictions yet");
    const failed = render("live", [delivery], { leaderboard: "error" });
    expect(failed).toContain("Couldn’t load the leaderboard");
    expect(failed).toContain("4/0");
    expect(failed).toContain("Demo Bowler 1");
  });

  it("displays ranked fans in API order, including zero points", () => {
    const html = render("live", [], { leaderboard: [
      { userId: "a", name: "Asha", points: 13 },
      { userId: "b", name: "Dev", points: 0 }
    ] });
    expect(html).toContain("Asha");
    expect(html).toContain("Dev");
    expect(html.indexOf("Asha")).toBeLessThan(html.indexOf("Dev"));
    expect(html).toContain(">13<");
    expect(html).toContain(">0<");
  });

  it("explains live-only chat and renders received text safely during reconnect", () => {
    const empty = render("live");
    expect(empty).toContain("New messages appear while you are connected.");
    expect(empty).toContain("Earlier messages aren’t shown.");
    const html = render("reconnecting", [], { chat: [{
      id: "12", userId: "a", name: "Asha", text: "<b>Great catch!</b>", createdAt: delivery.createdAt
    }] });
    expect(html).toContain("Asha");
    expect(html).toContain("&lt;b&gt;Great catch!&lt;/b&gt;");
    expect(html).toContain(delivery.createdAt);
    expect(html).not.toContain("Earlier messages aren’t shown.");
  });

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
    expect(html.match(/>#\d+</g)).toEqual([">#2<", ">#1<"]);
  });

  it("shows an innings boundary when a previous innings appears in the feed", () => {
    const html = render("live", [delivery, { ...delivery, seq: 2, id: 2, innings: 2 }]);
    expect(html).toContain("2nd innings");
    expect(html).toContain("1st innings");
  });

  it("uses first/second innings labels for later match cycles", () => {
    expect(render("live", [{ ...delivery, innings: 63 }])).toContain("1st innings");
    expect(render("live", [{ ...delivery, innings: 64 }])).toContain("2nd innings");
    expect(render("live", [{ ...delivery, innings: 63 }])).not.toContain("63rd innings");
  });
});
