import { computeScore, type Score } from "./computeScore.js";
import { inningsComplete, isChase, t20 } from "./simulator.js";
import type { BallRow } from "./types.js";

type Delivery = BallRow & { innings: number; seq: number };
type Teams = { team1: string; team2: string };
export const demoTeams = { team1: "Mumbai Mariners", team2: "Delhi Falcons" };
type Result = { type: "tie" } | { type: "win"; winner: string; runs: number } |
  { type: "win"; winner: string; wickets: number };

function resultFor(first: Score, chase: Score, teams: Teams): Result {
  if (chase.runs === first.runs) return { type: "tie" };
  if (chase.runs > first.runs) {
    return { type: "win", winner: teams.team2, wickets: t20.wickets - chase.wickets };
  }
  return { type: "win", winner: teams.team1, runs: first.runs - chase.runs };
}

function inningsStart(history: readonly Delivery[], end: number) {
  let start = end;
  while (start > 0 && history[start - 1].innings === history[end - 1].innings) start--;
  return start;
}

// Use the latest contiguous pair, including histories with legacy 1, 2, 1, 2 labels.
export function matchState<T extends Delivery>(history: readonly T[], teams: Teams, currentInnings?: number) {
  const last = history.at(-1);
  const start = inningsStart(history, history.length);
  const latest = history.slice(start);
  const latestScore = computeScore(latest);
  const previous = last && isChase(last.innings) && start > 0 && history[start - 1].innings === last.innings - 1
    ? computeScore(history.slice(inningsStart(history, start), start))
    : null;
  const chaseTarget = previous ? previous.runs + 1 : null;
  const complete = inningsComplete(latestScore, chaseTarget);
  const innings = currentInnings ?? (last ? last.innings + Number(complete) : 1);
  const active = last?.innings === innings;
  const empty = computeScore([]);
  const score = active ? latestScore : empty;
  const result = previous && complete ? resultFor(previous, latestScore, teams) : null;
  // The runner advances on the final ball. Keep the finished pair visible
  // until the new cycle opens, while the active score and predictions reset.
  const chasing = isChase(innings);
  const firstInnings = result && last ? last.innings - 1 : innings - Number(chasing);
  const first = last?.innings === firstInnings ? latestScore
    : last?.innings === firstInnings + 1 ? previous : null;
  const chase = result ? latestScore : chasing ? score : empty;
  const target = chasing && first ? first.runs + 1 : null;
  const runsNeeded = target === null ? null : Math.max(0, target - score.runs);
  const ballsRemaining = Math.max(0, t20.overs * 6 - score.legalBalls);
  const requiredRunRate = runsNeeded !== null && ballsRemaining > 0 && !result
    ? Math.round(runsNeeded * 600 / ballsRemaining) / 100 : null;
  const { team1, team2 } = teams;
  return {
    currentInnings: innings, score, lastSeq: last?.seq ?? 0,
    battingTeam: chasing ? team2 : team1,
    bowlingTeam: chasing ? team1 : team2,
    inningsScores: [
      { innings: firstInnings, battingTeam: team1, bowlingTeam: team2, score: first ?? empty },
      { innings: firstInnings + 1, battingTeam: team2, bowlingTeam: team1, score: chase }
    ],
    target, runsNeeded, ballsRemaining, currentRunRate: score.runRate, requiredRunRate, result,
    deliveries: active ? latest : []
  };
}

export type MatchSnapshot = Omit<ReturnType<typeof matchState>, "deliveries">;
