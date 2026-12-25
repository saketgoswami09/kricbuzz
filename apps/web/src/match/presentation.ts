import { computeScore, type Ball } from "./match";

const extraNames = { none: "", no_ball: "No ball", wide: "Wide", bye: "Bye", leg_bye: "Leg bye" };

export function outcome(ball: Ball) {
  const result = deliveryOutcome(ball);
  return ball.freeHit ? { ...result, text: "Free hit · " + result.text } : result;
}

export function deliveryOutcome(ball: Ball) {
  const { runs, wickets } = computeScore([ball]);
  const total = runs === 1 ? "1 run" : runs + " runs";
  const extra = extraNames[ball.extrasType];
  if (wickets) {
    const kind = ball.wicketType?.replace("_", " ");
    return { tone: "wicket", mark: "W", text: ["Wicket", kind, extra, runs && total].filter(Boolean).join(" · ") };
  }
  if (extra) {
    const mark = { wide: "Wd", no_ball: "Nb", bye: "B", leg_bye: "Lb", none: "" }[ball.extrasType];
    return { tone: "extra", mark, text: extra + " · " + total };
  }
  const tone = runs === 6 ? "six" : runs === 4 ? "four" : runs ? "run" : "dot";
  return { tone, mark: runs, text: runs === 4 ? "Four" : runs === 6 ? "Six" : runs ? total : "Dot ball" };
}

export function inningsLabel(innings: number) {
  // Odd/even IDs identify the first/chase innings in each simulator cycle.
  // This is presentation only; replay and prediction IDs are unchanged.
  return innings % 2 ? "1st innings" : "2nd innings";
}

export function count(value: number, unit: string) {
  return `${value} ${unit}${value === 1 ? "" : "s"}`;
}

