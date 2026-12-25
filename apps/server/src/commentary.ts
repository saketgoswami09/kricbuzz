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
  return lines.every(isShortLine) ? lines : [`${lead}.`];
}

function isShortLine(text: unknown): text is string {
  return typeof text === "string" && text.length <= 160 && !!text.trim() && !/[\r\n\u2028\u2029]/.test(text);
}

async function selectLine(lines: string[], llm?: LlmClient) {
  if (!llm || lines.length === 1) return lines[0];
  let timer: NodeJS.Timeout | undefined;
  try {
    const timeout = new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), 3000); });
    const result = await Promise.race([llm.commentary([...lines]), timeout]);
    if (result && lines.includes(result.text)) return result.text;
  } catch {
    // A missing or invalid response leaves the first verified line available.
  } finally {
    clearTimeout(timer);
  }
  return lines[0];
}

export function createCommentaryPublisher(
  redis: Pick<ReturnType<typeof createClient>, "publish">, llm?: LlmClient
): PublishCommentary {
  return async ball => {
    const text = await selectLine(verifiedLines(ball), llm);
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
