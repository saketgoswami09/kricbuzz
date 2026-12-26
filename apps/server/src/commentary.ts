import type { createClient } from "redis";
import { computeScore } from "./computeScore.js";
import type { LlmClient } from "./llm.js";
import type { balls } from "./schema.js";

type SavedBall = typeof balls.$inferSelect;
export type PublishCommentary = (ball: SavedBall) => Promise<void>;
export const commentaryChannel = "krikbuzz:commentary";
export type CommentaryEvent = { matchId: string; seq: number; text: string };

const extras = { none: "", no_ball: "no-ball, ", wide: "wide, ", bye: "bye, ", leg_bye: "leg bye, " };

function verifiedLines(ball: SavedBall) {
  const { runs, wickets } = computeScore([ball]);
  const tally = runs === 0 ? "no run" : `${runs} run${runs === 1 ? "" : "s"}`;
  const outcome = (ball.freeHit ? "free hit, " : "") + extras[ball.extrasType] + tally + (wickets ? " and a wicket" : "");
  const lead = outcome[0].toUpperCase() + outcome.slice(1);
  const { bowler, batter } = ball;
  const lines = [`${bowler} to ${batter}, ${outcome}.`, `${lead} as ${batter} faces ${bowler}.`];
  return { outcome, lines: lines.every(isShortLine) ? lines : [`${lead}.`] };
}

function isShortLine(text: unknown): text is string {
  return typeof text === "string" && text.length <= 160 && !!text.trim() && !/[\r\n\u2028\u2029]/.test(text);
}

async function selectLine(lines: string[], llm: LlmClient) {
  let timer: NodeJS.Timeout | undefined;
  try {
    const timeout = new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), 3000); });
    const result = await Promise.race([llm.commentary([...lines]), timeout]);
    if (result && lines.includes(result.text)) return lines.indexOf(result.text);
  } catch {
    // A missing or invalid response leaves the first verified line available.
  } finally {
    clearTimeout(timer);
  }
}

export function createCommentaryPublisher(
  redis: Pick<ReturnType<typeof createClient>, "publish">, llm?: LlmClient, budget?: { dailyLimit: number }
): PublishCommentary {
  // The continuous simulator can emit over 31,000 balls a day. Remember only
  // the template index so every name and fact still comes from this delivery.
  const choices = new Map<string, number>();
  let renewAt = 0;
  let requests = 0;
  let retryAt = 0;

  return async ball => {
    const { outcome, lines } = verifiedLines(ball);
    const now = Date.now();
    if (budget && now >= renewAt) {
      choices.clear();
      requests = 0;
      renewAt = now + 24 * 60 * 60 * 1000;
    }
    let choice = choices.get(outcome);
    if (llm && lines.length > 1 && choice === undefined && now >= retryAt &&
        (!budget || requests < budget.dailyLimit)) {
      requests++;
      choice = await selectLine(lines, llm);
      if (budget) {
        if (choice === undefined) {
          retryAt = Date.now() + 15 * 60 * 1000;
          console.warn("Commentary provider unavailable, pausing requests for 15 minutes");
        } else {
          choices.set(outcome, choice);
          console.info("Commentary provider selection verified for seq", ball.seq);
        }
      }
    }
    const text = lines[choice ?? 0] ?? lines[0];
    const event: CommentaryEvent = { matchId: ball.matchId, seq: ball.seq, text };
    await redis.publish(commentaryChannel, JSON.stringify(event));
  };
}

export function parseCommentary(payload: string): CommentaryEvent | undefined {
  let event: CommentaryEvent;
  try {
    event = JSON.parse(payload);
  } catch {
    return;
  }
  if (typeof event?.matchId === "string" && Number.isSafeInteger(event.seq) && event.seq > 0 &&
      isShortLine(event.text)) return event;
}
