import type { balls } from "./schema.js";
import { countsAsWicket } from "./computeScore.js";

export const t20 = { overs: 20, wickets: 10 };
export const squads = [
  [
    "Aarav Mehta", "Rohan Shah", "Ishan Kale", "Dev Patel", "Manav Joshi", "Yash Desai",
    "Kunal Rao", "Nikhil Naik", "Sahil More", "Aditya Sen", "Om Bhat"
  ],
  [
    "Kabir Singh", "Arjun Khanna", "Neel Verma", "Rahul Sethi", "Sameer Gill", "Varun Anand",
    "Vikram Rao", "Ankit Nair", "Rishi Das", "Mohit Jain", "Aman Malik"
  ]
];

export type SimulatorState = {
  innings: number;
  legalBalls: number;
  wickets: number;
  runs: number;
  target: number | null;
  striker: string;
  nonStriker: string;
  remaining: readonly string[];
  freeHit: boolean;
};

export type GeneratedBall = Pick<
  typeof balls.$inferSelect,
  "innings" | "over" | "ballInOver" | "batter" | "bowler" | "freeHit" |
  "runsBat" | "extrasType" | "extrasRuns" | "isLegal" | "isWicket" | "wicketType"
> & { nonStriker: string };

export type Rng = () => number;

export function createInitialState(innings = 1): SimulatorState {
  const [striker, nonStriker, ...remaining] = battingOrder(innings);
  return { innings, legalBalls: 0, wickets: 0, runs: 0, target: null, striker, nonStriker, remaining, freeHit: false };
}

export function isChase(innings: number) {
  return innings % 2 === 0;
}

export function battingOrder(innings: number) {
  return squads[(innings - 1) % 2];
}

export function createSeededRng(seed: number, draws = 0): Rng {
  // Mulberry32 advances by a fixed increment, so a runner can resume at the
  // next draw after a restart without generating all earlier outcomes again.
  let value = (seed + Math.imul(draws, 0x6d2b79f5)) >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let mixed = value;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function inningsComplete(score: Pick<SimulatorState, "legalBalls" | "wickets" | "runs">, target: number | null) {
  return score.wickets >= t20.wickets || score.legalBalls >= t20.overs * 6 ||
    (target !== null && score.runs >= target);
}

export function advanceState(state: SimulatorState, ball: GeneratedBall): SimulatorState {
  const legalBalls = state.legalBalls + Number(ball.isLegal);
  const dismissed = countsAsWicket(ball);
  const wickets = state.wickets + Number(dismissed);
  const runs = state.runs + ball.runsBat + ball.extrasRuns;

  if (inningsComplete({ legalBalls, wickets, runs }, isChase(state.innings) ? state.target : null)) {
    const next = createInitialState(state.innings + 1);
    if (!isChase(state.innings)) next.target = runs + 1;
    return next;
  }

  // A replacement takes the dismissed striker's end before any changes of ends.
  let striker = dismissed ? state.remaining[0] : state.striker;
  let nonStriker = state.nonStriker;
  const remaining = dismissed ? state.remaining.slice(1) : state.remaining;
  const penalty = ball.extrasType === "no_ball" || ball.extrasType === "wide" ? 1 : 0;
  const completedRuns = ball.runsBat + ball.extrasRuns - penalty;
  if (completedRuns % 2 === 1) [striker, nonStriker] = [nonStriker, striker];
  if (ball.isLegal && legalBalls % 6 === 0) [striker, nonStriker] = [nonStriker, striker];
  const freeHit = ball.extrasType === "no_ball" || (ball.freeHit && ball.extrasType === "wide");
  return { ...state, legalBalls, wickets, runs, striker, nonStriker, remaining, freeHit };
}

export function generateBall(state: SimulatorState, rng: Rng): { ball: GeneratedBall; state: SimulatorState } {
  const roll = rng();
  const over = Math.floor(state.legalBalls / 6);
  const bowling = squads[state.innings % 2];
  const ball: GeneratedBall = {
    innings: state.innings,
    over,
    ballInOver: (state.legalBalls % 6) + 1,
    batter: state.striker,
    nonStriker: state.nonStriker,
    freeHit: state.freeHit,
    bowler: bowling[6 + over % 5],
    runsBat: 0,
    extrasType: "none",
    extrasRuns: 0,
    isLegal: true,
    isWicket: false,
    wicketType: null
  };

  if (roll < 0.30) ball.runsBat = 0;
  else if (roll < 0.57) ball.runsBat = 1;
  else if (roll < 0.76) ball.runsBat = 2;
  else if (roll < 0.88) ball.runsBat = 4;
  else if (roll < 0.92) ball.runsBat = 6;
  else if (roll < 0.95) {
    if (!ball.freeHit) {
      ball.isWicket = true;
      ball.wicketType = "caught";
    }
  } else if (roll < 0.98) {
    ball.extrasType = "wide";
    ball.extrasRuns = 1;
    ball.isLegal = false;
  } else {
    ball.extrasType = "no_ball";
    ball.extrasRuns = 1;
    ball.isLegal = false;
  }

  return { ball, state: advanceState(state, ball) };
}
