import type { Ball, currentInnings } from "../../match/match";

// Shared presentation rows for the scorecard and batting leaderboard.
// Preserve the scorecard's latest contiguous innings-pair selection.
export function battingCards(current: ReturnType<typeof currentInnings>, balls: readonly Ball[]) {
  let end = balls.length;
  return current.inningsScores.slice().reverse().map(({ innings, battingTeam, score }) => {
    let start = end;
    while (start && balls[start - 1].innings === innings) start--;
    const batters = new Map<string, { runs: number; fours: number; sixes: number }>();
    let extras = 0;
    for (let i = start; i < end; i++) {
      const { batter, runsBat, extrasRuns } = balls[i];
      const row = batters.get(batter) ?? { runs: 0, fours: 0, sixes: 0 };
      row.runs += runsBat;
      if (runsBat === 4) row.fours++;
      if (runsBat === 6) row.sixes++;
      batters.set(batter, row);
      extras += extrasRuns;
    }
    end = start;
    return { innings, battingTeam, score, batters: [...batters].map(([name, figures]) => ({ name, ...figures })), extras };
  }).reverse();
}
