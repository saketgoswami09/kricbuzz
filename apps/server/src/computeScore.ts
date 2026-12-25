import type { BallRow } from "./types.js";

export type Score = {
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
};

export function countsAsWicket(ball: BallRow) {
  if (!ball.isWicket) return false;
  if (ball.freeHit || ball.extrasType === "no_ball") return ball.wicketType === "run_out";
  return (
    ball.isLegal ||
    (ball.extrasType === "wide" && (ball.wicketType === "stumped" || ball.wicketType === "run_out"))
  );
}

export function computeScore(balls: readonly BallRow[]): Score {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;

  for (const ball of balls) {
    runs += ball.runsBat + ball.extrasRuns;
    if (ball.isLegal) legalBalls++;

    if (countsAsWicket(ball)) wickets++;
  }

  return {
    runs,
    wickets,
    legalBalls,
    overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
    runRate: legalBalls === 0 ? 0 : Math.round((runs * 600) / legalBalls) / 100
  };
}
