import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { MatchContext } from "../src/features/scorecard/MatchContext";
import { currentInnings, type Ball } from "../src/match/match";

const ball: Ball = {
  id: 1, matchId: "demo", seq: 1, innings: 63, over: 0, ballInOver: 1,
  batter: "Rohan", nonStriker: "Aarav", bowler: "Kabir", freeHit: false,
  runsBat: 4, extrasRuns: 0, extrasType: "none", isLegal: true,
  isWicket: false, wicketType: null, createdAt: "2026-01-01T00:00:00Z"
};

it("labels recorded players as last-delivery facts and shows only recorded over outcomes", () => {
  const balls: Ball[] = [ball, { ...ball, seq: 2, isLegal: false, runsBat: 0, extrasType: "wide", extrasRuns: 1 }];
  const html = renderToStaticMarkup(<MatchContext current={currentInnings(balls)} balls={balls} />);
  for (const text of ["Last delivery", "Rohan", "Aarav", "Kabir", "This over", "Wide"]) expect(html).toContain(text);
  expect(html.match(/<li /g)).toHaveLength(2);
  expect(html).not.toContain("At the crease");
});

it("does not carry players across an empty innings transition or invent missing partners", () => {
  const next = renderToStaticMarkup(<MatchContext current={currentInnings([ball], 64)} balls={[ball]} />);
  expect(next).not.toContain("Rohan");
  expect(next).not.toContain("Kabir");
  const missing = [{ ...ball, nonStriker: null }];
  expect(renderToStaticMarkup(<MatchContext current={currentInnings(missing)} balls={missing} />)).not.toContain("Non-striker");
});
