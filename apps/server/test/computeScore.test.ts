import { describe, expect, it } from "vitest";
import { computeScore } from "../src/computeScore.js";
import type { BallRow } from "../src/types.js";

const ball = (values: Partial<BallRow> = {}): BallRow => ({
  runsBat: 0,
  extrasType: "none",
  extrasRuns: 0,
  isLegal: true,
  isWicket: false,
  wicketType: null,
  ...values
});

describe("computeScore", () => {
  it("counts only run-outs on free hits, including a wide that would otherwise allow stumping", () => {
    const protectedBall = { freeHit: true, isWicket: true };
    expect(computeScore([
      ball({ ...protectedBall, wicketType: "caught" }),
      ball({ ...protectedBall, wicketType: "bowled" }),
      ball({ ...protectedBall, wicketType: "stumped", extrasType: "wide", isLegal: false, extrasRuns: 1 }),
      ball({ ...protectedBall, wicketType: "run_out" })
    ])).toMatchObject({ wickets: 1, legalBalls: 3, runs: 1 });
  });
  it("adds wide and no-ball runs without counting either delivery as legal", () => {
    expect(computeScore([
      ball({ extrasType: "wide", extrasRuns: 2, isLegal: false }),
      ball({ runsBat: 4, extrasType: "no_ball", extrasRuns: 1, isLegal: false }),
      ball({ runsBat: 1 })
    ])).toMatchObject({ runs: 8, legalBalls: 1, overs: "0.1", runRate: 48 });
  });

  it("uses isLegal rather than extrasType to count legal deliveries", () => {
    expect(computeScore([
      ball({ extrasType: "none", isLegal: false }),
      ball({ extrasType: "wide", extrasRuns: 1, isLegal: true })
    ])).toMatchObject({ runs: 1, legalBalls: 1, overs: "0.1" });
  });

  it("displays 22 legal balls as 3.4 overs", () => {
    const balls = Array.from({ length: 22 }, () => ball({ runsBat: 1 }));
    expect(computeScore(balls)).toMatchObject({
      runs: 22, legalBalls: 22, overs: "3.4", runRate: 6
    });
  });

  it("displays an exact multiple of six legal balls as 2.0 overs", () => {
    const balls = Array.from({ length: 12 }, () => ball());
    expect(computeScore(balls).overs).toBe("2.0");
  });

  it("counts run-out on a no-ball but not caught on a no-ball", () => {
    const score = computeScore([
      ball({ extrasType: "no_ball", extrasRuns: 1, isLegal: false, isWicket: true, wicketType: "run_out" }),
      ball({ extrasType: "no_ball", extrasRuns: 1, isLegal: false, isWicket: true, wicketType: "caught" }),
      ball({ isWicket: true, wicketType: "caught" })
    ]);
    expect(score).toMatchObject({ runs: 2, wickets: 2, legalBalls: 1 });
  });

  it("counts a flagged wicket on a legal ball even without a wicket type", () => {
    // A missing wicketType does not erase an explicitly flagged legal-ball wicket.
    expect(computeScore([
      ball({ isWicket: true, wicketType: null })
    ])).toMatchObject({ wickets: 1, legalBalls: 1 });
  });

  it("counts stumped and run-out on wides while keeping those balls illegal", () => {
    expect(computeScore([
      ball({ extrasType: "wide", extrasRuns: 1, isLegal: false, isWicket: true, wicketType: "stumped" }),
      ball({ extrasType: "wide", extrasRuns: 1, isLegal: false, isWicket: true, wicketType: "run_out" })
    ])).toMatchObject({ runs: 2, wickets: 2, legalBalls: 0, overs: "0.0", runRate: 0 });
  });

  it("does not count hit_wicket on a wide", () => {
    expect(computeScore([
      ball({ extrasType: "wide", extrasRuns: 1, isLegal: false, isWicket: true, wicketType: "hit_wicket" })
    ])).toMatchObject({ runs: 1, wickets: 0, legalBalls: 0 });
  });

  it("includes byes on a no-ball in extrasRuns and keeps the ball illegal", () => {
    // A compound no-ball + byes delivery uses the primary extrasType no_ball;
    // extrasRuns contains the no-ball penalty and the byes together.
    expect(computeScore([
      ball({ extrasType: "no_ball", extrasRuns: 3, isLegal: false }),
      ball({ runsBat: 1 })
    ])).toMatchObject({ runs: 4, legalBalls: 1, overs: "0.1", runRate: 24 });
  });

  it("returns a zero run rate when there are no legal balls", () => {
    expect(computeScore([])).toMatchObject({
      runs: 0, wickets: 0, legalBalls: 0, overs: "0.0", runRate: 0
    });
    expect(computeScore([
      ball({ extrasType: "wide", extrasRuns: 1, isLegal: false })
    ]).runRate).toBe(0);
  });

  it("adds byes and leg-byes and counts both as legal balls", () => {
    expect(computeScore([
      ball({ extrasType: "bye", extrasRuns: 2 }),
      ball({ extrasType: "leg_bye", extrasRuns: 1 })
    ])).toMatchObject({ runs: 3, legalBalls: 2, overs: "0.2", runRate: 9 });
  });

  it("rounds run rate to two decimals", () => {
    const fourBalls = [ball({ runsBat: 1 }), ball({ runsBat: 2 }), ball({ runsBat: 3 }), ball({ runsBat: 1 })];
    expect(computeScore(fourBalls).runRate).toBe(10.5);
    const sevenBalls = [...fourBalls, ball({ runsBat: 1 }), ball(), ball()];
    expect(computeScore(sevenBalls).runRate).toBe(6.86);
  });

  it("matches the hand-computed innings", () => {
    const balls = [
      ball({ runsBat: 1 }),
      ball({ runsBat: 4 }),
      ball({ extrasType: "wide", extrasRuns: 1, isLegal: false }),
      ball(),
      ball({ isWicket: true, wicketType: "caught" }),
      ball({ runsBat: 2 }),
      ball({ runsBat: 6 }),
      ball({ extrasType: "no_ball", extrasRuns: 1, runsBat: 1, isLegal: false }),
      ball({ runsBat: 1 })
    ];

    expect(computeScore(balls)).toEqual({
      runs: 17,
      legalBalls: 7,
      overs: "1.1",
      wickets: 1,
      runRate: 14.57
    });
  });
});
