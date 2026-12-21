import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { computeScore } from "../src/computeScore.js";
import type { BallRow } from "../src/types.js";

const ballArb: fc.Arbitrary<BallRow> = fc.record({
  runsBat: fc.integer({ min: 0, max: 6 }),
  extrasType: fc.constantFrom("none", "wide", "no_ball", "bye", "leg_bye"),
  extrasRuns: fc.integer({ min: 0, max: 6 }),
  isLegal: fc.boolean(),
  isWicket: fc.boolean(),
  wicketType: fc.constantFrom(null, "caught", "bowled", "lbw", "run_out", "stumped", "hit_wicket")
});
const ballsArb = fc.array(ballArb, { maxLength: 100 });

describe("computeScore properties", () => {
  it("legalBalls equals the count of isLegal=true rows", () => {
    fc.assert(fc.property(ballsArb, (balls) => {
      expect(computeScore(balls).legalBalls).toBe(balls.filter((ball) => ball.isLegal).length);
    }));
  });

  it("runs equals the sum of runsBat and extrasRuns", () => {
    fc.assert(fc.property(ballsArb, (balls) => {
      expect(computeScore(balls).runs).toBe(
        balls.reduce((total, ball) => total + ball.runsBat + ball.extrasRuns, 0)
      );
    }));
  });

  it("appending an illegal ball never changes overs", () => {
    fc.assert(fc.property(ballsArb, ballArb, (balls, nextBall) => {
      expect(computeScore([...balls, { ...nextBall, isLegal: false }]).overs)
        .toBe(computeScore(balls).overs);
    }));
  });

  it("the ball part of overs is always between 0 and 5", () => {
    fc.assert(fc.property(ballsArb, (balls) => {
      const ballPart = Number(computeScore(balls).overs.split(".")[1]);
      expect(Number.isInteger(ballPart)).toBe(true);
      expect(ballPart).toBeGreaterThanOrEqual(0);
      expect(ballPart).toBeLessThanOrEqual(5);
    }));
  });

  it("shuffling balls never changes runs or wickets", () => {
    const shuffledBallsArb = fc.array(ballArb, { minLength: 1, maxLength: 100 }).chain((balls) =>
      fc.tuple(fc.constant(balls), fc.shuffledSubarray(balls, {
        minLength: balls.length,
        maxLength: balls.length
      }))
    );

    fc.assert(fc.property(shuffledBallsArb, ([balls, shuffled]) => {
      expect(computeScore(shuffled)).toMatchObject({
        runs: computeScore(balls).runs,
        wickets: computeScore(balls).wickets
      });
    }));
  });
});
