import { describe, expect, it } from "vitest";
import { computeScore } from "../src/computeScore.js";

describe("computeScore", () => {
  it("adds wide and no-ball runs without counting either delivery as legal", () => {
    const score = computeScore([
      { runsOffBat: 0, wideRuns: 2 },
      { runsOffBat: 4, noBallRuns: 1 },
      { runsOffBat: 1 }
    ]);

    expect(score).toMatchObject({
      runs: 8,
      legalBalls: 1,
      overs: "0.1",
      runRate: 48
    });
  });

  it("displays six legal balls as one over and uses balls within the over", () => {
    const balls = Array.from({ length: 22 }, () => ({ runsOffBat: 1 }));

    expect(computeScore(balls)).toMatchObject({
      runs: 22,
      legalBalls: 22,
      overs: "3.4",
      runRate: 6
    });
    expect(computeScore(balls.slice(0, 6)).overs).toBe("1.0");
  });

  it("counts a run-out on a no-ball but not a caught dismissal", () => {
    // This score model permits only run_out on a no-ball; other dismissal
    // types are ignored there. A normal legal-ball dismissal still counts.
    const score = computeScore([
      { runsOffBat: 0, noBallRuns: 1, dismissalType: "run_out" },
      { runsOffBat: 0, noBallRuns: 1, dismissalType: "caught" },
      { runsOffBat: 0, dismissalType: "caught" }
    ]);

    expect(score).toMatchObject({ runs: 2, wickets: 2, legalBalls: 1 });
  });

  it("returns a zero run rate with no legal balls", () => {
    expect(computeScore([])).toMatchObject({
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      overs: "0.0",
      runRate: 0
    });
    expect(computeScore([{ runsOffBat: 0, wideRuns: 1 }]).runRate).toBe(0);
  });

  it("adds byes and leg-byes and counts both deliveries as legal", () => {
    expect(computeScore([
      { runsOffBat: 0, byeRuns: 2 },
      { runsOffBat: 0, legByeRuns: 1 }
    ])).toMatchObject({
      runs: 3,
      legalBalls: 2,
      overs: "0.2",
      runRate: 9
    });
  });
});
