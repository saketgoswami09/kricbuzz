import type { MatchState } from "../../match/followDemo";
import type { Ball } from "../../match/match";
import { deliveryOutcome } from "../../match/presentation";

export type FeedState = Pick<MatchState, "balls" | "commentary">;
export type Over = { innings: number; over: number; deliveries: Ball[] };

export function groupOvers({ balls, commentary }: FeedState, limit: number, newest: boolean, highlights: boolean) {
  const groups: Over[] = [];
  let latest: Ball | undefined;
  // Walk from the live end so pagination never splits an over, even with extras.
  for (let i = balls.length - 1; i >= 0; i--) {
    const ball = balls[i];
    let group = groups.at(-1);
    if (!group || group.innings !== ball.innings || group.over !== ball.over) {
      if (groups.length === limit) break;
      group = { innings: ball.innings, over: ball.over, deliveries: [] };
      groups.push(group);
    }
    group.deliveries.push(ball);
    if (!latest && commentary?.has(ball.seq) && (!highlights || isHighlight(ball))) latest = ball;
  }
  const hasEarlier = groups.at(-1)?.deliveries.at(-1) !== balls[0];
  if (!newest) {
    groups.reverse();
    groups.forEach(group => group.deliveries.reverse());
  }
  // Keep the full over for the score, even when only a few deliveries are shown.
  const visible = highlights ? groups.filter(group => group.deliveries.some(isHighlight)) : groups;
  return { groups: visible, hasEarlier, latest };
}

export function isHighlight(ball: Ball) {
  return ball.runsBat === 4 || ball.runsBat === 6 ||
    (ball.isWicket && deliveryOutcome(ball).tone === "wicket");
}

