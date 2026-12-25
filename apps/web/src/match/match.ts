import { demoTeams, matchState, type MatchSnapshot } from "../../../server/src/matchState";
import type { balls, matches } from "../../../server/src/schema";

type JsonRow<T> = Omit<T, "createdAt"> & { createdAt: string };
// Each selected match opens in its own document, keeping cursors and drafts isolated.
const selected = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("match");
export const matchId = selected && selected !== "." && selected !== ".." ? selected : "demo";
export const matchPath = `/api/matches/${encodeURIComponent(matchId)}` as const;

export type Ball = JsonRow<typeof balls.$inferSelect>;
export type Match = JsonRow<typeof matches.$inferSelect> & MatchSnapshot;

export function currentInnings(history: readonly Ball[], initialInnings?: number, match?: Match) {
  // HTTP can be ahead of history. Only use the snapshot at the same cursor.
  const snapshot = match?.lastSeq === (history.at(-1)?.seq ?? 0)
    ? match : matchState(history, match ?? demoTeams, initialInnings);
  const innings = snapshot.currentInnings;
  const overNumber = Math.floor(snapshot.score.legalBalls / 6);
  const over: Ball[] = [];
  for (let i = history.length - 1; i >= 0; i--) {
    const ball = history[i];
    if (ball.innings !== innings || ball.over !== overNumber) break;
    over.unshift(ball);
  }
  return { ...snapshot, innings, over };
}

export { computeScore } from "../../../server/src/computeScore";
