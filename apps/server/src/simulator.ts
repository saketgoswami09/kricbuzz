import type { balls } from "./schema.js";

export type SimulatorState = {
  innings: number;
  legalBalls: number;
  wickets: number;
  runs: number;
  target: number | null;
};

export type GeneratedBall = Pick<
  typeof balls.$inferInsert,
  "innings" | "over" | "ballInOver" | "batter" | "bowler" |
  "runsBat" | "extrasType" | "extrasRuns" | "isLegal" | "isWicket" | "wicketType"
>;

export type Rng = () => number;

export function createInitialState(innings = 1): SimulatorState {
  return { innings, legalBalls: 0, wickets: 0, runs: 0, target: null };
}

export function isChase(innings: number) {
  return innings % 2 === 0;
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

export function advanceState(state: SimulatorState, ball: GeneratedBall): SimulatorState {
  const legalBalls = state.legalBalls + Number(ball.isLegal);
  const wickets = state.wickets + Number(ball.isWicket);
  const runs = state.runs + ball.runsBat + ball.extrasRuns;

  if (wickets >= 10 || legalBalls >= 120 || (isChase(state.innings) && runs >= (state.target ?? Infinity))) {
    const next = createInitialState(state.innings + 1);
    if (!isChase(state.innings)) next.target = runs + 1;
    return next;
  }

  return { ...state, legalBalls, wickets, runs };
}

export function generateBall(state: SimulatorState, rng: Rng): { ball: GeneratedBall; state: SimulatorState } {
  const roll = rng();
  const over = Math.floor(state.legalBalls / 6);
  const ball: GeneratedBall = {
    innings: state.innings,
    over,
    ballInOver: (state.legalBalls % 6) + 1,
    batter: `Demo Batter ${state.wickets + 1}`,
    bowler: `Demo Bowler ${(over % 5) + 1}`,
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
    ball.isWicket = true;
    ball.wicketType = "caught";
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
