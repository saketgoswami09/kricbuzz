import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ScoreCard } from "../src/features/scorecard/ScoreCard";
import { currentInnings, type Ball } from "../src/match/match";
import type { MatchState } from "../src/match/followDemo";

const ball: Ball = {
  id: 1, matchId: "demo", seq: 1, innings: 1, over: 0, ballInOver: 1,
  batter: "Batter", nonStriker: null, bowler: "Bowler", freeHit: false,
  runsBat: 4, extrasRuns: 0, extrasType: "none", isLegal: true,
  isWicket: false, wicketType: null, createdAt: "2026-01-01T00:00:00Z"
};

function scoreHeader(balls: Ball[], connection: MatchState["connection"] = "live") {
  const state: MatchState = { connection, balls, leaderboard: [], chat: [] };
  return renderToStaticMarkup(<ScoreCard state={state} current={currentInnings(balls)} />);
}

describe("match score header", () => {
  it("shows the real team pairing and omits unavailable rates", () => {
    const empty = scoreHeader([]).split('id="delivery-details"')[0];
    expect(empty).toContain("India vs Australia");
    expect(empty).not.toContain('aria-label="Target');
    expect(empty).not.toContain('aria-label="CRR');
    expect(empty).not.toContain('aria-label="RRR');
  });

  it("keeps the completed chase in the displayed cycle", () => {
    const html = scoreHeader([{ ...ball, innings: 63 }, { ...ball, innings: 64, seq: 2, runsBat: 6 }]);
    expect(html.split('id="delivery-details"')[0]).toContain("2nd innings");
    expect(html).toContain("Won by 10 wickets");
  });
  it("connects the active score to the batting team and identifies the simulated match", () => {
    const html = scoreHeader([ball]);
    expect(html).toContain("Demo match");
    expect(html).toContain("India");
    expect(html).toContain('aria-label="India score"');
    expect(html).toContain("4/0");
    expect(html).toContain("0.1");
    expect(html).toContain('aria-label="Overs: 0.1"');
  });

  it("shows the chase equation and retains a clear connection status", () => {
    const chase = { ...ball, id: 2, seq: 2, innings: 2, runsBat: 2 };
    const html = scoreHeader([ball, chase], "reconnecting");
    expect(html).toContain("Australia");
    expect(html).toContain("Need 3 runs in 119 balls");
    const summary = html.split('id="delivery-details"')[0];
    expect(summary).toContain("Target 5");
    expect(summary).toContain("CRR 12.00");
    expect(summary).toContain("RRR 0.15");
    expect(html).toContain("Reconnecting");
    expect(html.indexOf(">India<")).toBeLessThan(html.indexOf(">Australia<"));
    expect(html).toContain('aria-label="Australia score"');
    expect(html).toContain('data-active="true"');
  });

  it("marks an unplayed innings without fabricating win probabilities", () => {
    const html = scoreHeader([ball]);
    expect(html).toContain("Yet to bat");
    expect(html).not.toContain("% chance");
    expect(html).not.toContain("DRAW");
  });

  it("shows each team once, with live commentary tied to the latest ball", () => {
    const chase = { ...ball, id: 2, seq: 2, innings: 2, runsBat: 2 };
    const state: MatchState = { connection: "live", balls: [ball, chase], leaderboard: [], chat: [],
      commentary: new Map([[2, "A good shot."]]) };
    const html = renderToStaticMarkup(<ScoreCard state={state} current={currentInnings(state.balls)} />);
    expect(html.match(/>India</g)).toHaveLength(1);
    expect(html.match(/>Australia</g)).toHaveLength(1);
    expect(html).toContain("A good shot.");
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("motion-safe:animate-pulse");
  });

  it("uses locally bundled decorative flags for both demo teams", () => {
    const html = scoreHeader([ball]);
    expect(html.match(/<img /g)).toHaveLength(2);
    expect(html).toContain('data-flag="IND"');
    expect(html).toContain('data-flag="AUS"');
    expect(html).toContain('alt=""');
  });

  it("counts the last eight outcomes once each, including wides and wickets", () => {
    const balls = Array.from({ length: 9 }, (_, i) => ({ ...ball, seq: i + 1, runsBat: i < 5 ? 1 : 0 }));
    const html = scoreHeader([...balls.slice(0, 7),
      { ...balls[7], isLegal: false, extrasType: "wide", extrasRuns: 1 },
      { ...balls[8], isWicket: true, wicketType: "bowled" }]);
    expect(html).toContain("5 scoring, 2 dots, 1 wicket");
    expect(html).toContain("62.5%");
    expect(html).toContain("12.5%");
    expect(scoreHeader([])).not.toContain("NaN");
  });

  it("does not assign demo flags to other teams", () => {
    const snapshot = currentInnings([ball]);
    const match = { ...snapshot, id: "other", status: "live", createdAt: ball.createdAt,
      team1: "Lions", team2: "Tigers", battingTeam: "Lions", bowlingTeam: "Tigers",
      inningsScores: snapshot.inningsScores.map((side, index) => ({ ...side, battingTeam: index ? "Tigers" : "Lions" })) };
    const state: MatchState = { connection: "live", balls: [ball], leaderboard: [], chat: [], match };
    const html = renderToStaticMarkup(<ScoreCard state={state} current={currentInnings(state.balls, undefined, match)} />);
    expect(html).toContain("Lions");
    expect(html).not.toContain("<img ");
  });

  it("compares scores at equal legal balls, including extras and excluding later first-innings runs", () => {
    const chase = { ...ball, innings: 2, seq: 3, runsBat: 2 };
    const history = [ball, { ...ball, seq: 2, runsBat: 6 }, chase];
    expect(scoreHeader(history)).toContain("India ahead by 2 runs");
    const wide = { ...chase, seq: 4, runsBat: 0, extrasType: "wide" as const, extrasRuns: 1, isLegal: false };
    const html = scoreHeader([...history, wide]);
    expect(html).toContain("India ahead by 1 run");
    expect(html).toContain("after 1 legal ball");
    expect(html.match(/<polyline /g)).toHaveLength(2);
    expect(scoreHeader([...history, { ...wide, extrasRuns: 2 }])).toContain("Scores level");
    expect(scoreHeader([...history, { ...wide, extrasRuns: 3 }])).toContain("Australia ahead by 1 run");
  });

  it("shows a first-innings curve, a final result, and no stale lead on the next cycle", () => {
    const chase = { ...ball, innings: 2, seq: 2, runsBat: 6 };
    expect(scoreHeader([ball])).toContain("Run comparison");
    expect(scoreHeader([ball])).not.toContain("ahead by");
    expect(scoreHeader([ball, chase])).not.toContain("ahead by");
    const next = scoreHeader([ball, chase, { ...ball, seq: 3, innings: 3 }]);
    expect(next.match(/<polyline /g)).toHaveLength(1);
    expect(next).not.toContain("ahead by");
    expect(next).not.toContain("NaN");
  });
});
