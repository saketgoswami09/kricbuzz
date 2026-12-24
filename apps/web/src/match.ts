import { computeScore, type Score } from "../../server/src/computeScore";
import { advanceState, isChase } from "../../server/src/simulator";
import type { balls, matches } from "../../server/src/schema";

type JsonRow<T> = Omit<T, "createdAt"> & { createdAt: string };
// Each selected match opens in its own document, keeping cursors and drafts isolated.
const selected = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("match");
export const matchId = selected && selected !== "." && selected !== ".." ? selected : "demo";
export const matchPath = `/api/matches/${encodeURIComponent(matchId)}` as const;

export type Ball = JsonRow<typeof balls.$inferSelect>;
export type Match = JsonRow<typeof matches.$inferSelect> & { score: Score };

function inningsStart(history: readonly Ball[], end: number) {
  let start = end;
  while (start > 0 && history[start - 1].innings === history[end - 1].innings) start--;
  return start;
}

// HTTP supplies currentInnings. A live frame only identifies the innings just
// played, so use the demo runner's transition rule for the last delivery.
function afterDelivery(history: readonly Ball[], start: number) {
  const last = history.at(-1)!;
  const before = computeScore(history.slice(start, -1));
  const target = isChase(last.innings) && start > 0
    ? computeScore(history.slice(inningsStart(history, start), start)).runs + 1
    : null;
  return advanceState({
    innings: last.innings, target,
    runs: before.runs, wickets: before.wickets, legalBalls: before.legalBalls
  }, { ...last, isWicket: computeScore([last]).wickets === 1 }).innings;
}

export function currentInnings(history: readonly Ball[], initialInnings?: number) {
  const start = inningsStart(history, history.length);
  const last = history.at(-1);
  const innings = initialInnings ?? (last ? afterDelivery(history, start) : 1);
  const deliveries = last?.innings === innings ? history.slice(start) : [];
  const score = computeScore(deliveries);
  const over = deliveries.filter(ball => ball.over === Math.floor(score.legalBalls / 6));
  return { innings, score, over };
}

export { computeScore };
