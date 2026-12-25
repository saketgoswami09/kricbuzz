import { describe, expect, it } from "vitest";
import { advanceState, createInitialState, createSeededRng, generateBall, squads } from "../src/simulator.js";

describe("strike and free hits", () => {
  const [first, second, third] = squads[0];
  const opening = createInitialState();
  const dot = generateBall(opening, () => 0).ball;
  const noBall = generateBall(opening, () => 0.99).ball;

  it.each([
    [0.4, second, first], [0.6, first, second], [0.8, first, second], [0.9, first, second]
  ] as const)("rotates only for odd completed runs (roll %s)", (roll, striker, nonStriker) => {
    const { ball, state } = generateBall(opening, () => roll);
    expect(ball).toMatchObject({ batter: first, nonStriker: second, freeHit: false });
    expect(generateBall(state, () => 0).ball).toMatchObject({ batter: striker, nonStriker });
  });

  it.each([0, 1, 2])("swaps again on the sixth legal ball with %s runs", runsBat => {
    const next = advanceState({ ...opening, legalBalls: 5 }, { ...dot, runsBat });
    expect(generateBall(next, () => 0).ball).toMatchObject({
      over: 1, ballInOver: 1, batter: runsBat === 1 ? first : second,
      nonStriker: runsBat === 1 ? second : first
    });
  });

  it.each([
    { extrasType: "no_ball", extrasRuns: 1, runsBat: 0, striker: first },
    { extrasType: "no_ball", extrasRuns: 1, runsBat: 1, striker: second },
    { extrasType: "no_ball", extrasRuns: 2, runsBat: 0, striker: second },
    { extrasType: "no_ball", extrasRuns: 3, runsBat: 0, striker: first },
    { extrasType: "wide", extrasRuns: 1, runsBat: 0, striker: first },
    { extrasType: "wide", extrasRuns: 2, runsBat: 0, striker: second },
    { extrasType: "bye", extrasRuns: 1, runsBat: 0, striker: second },
    { extrasType: "leg_bye", extrasRuns: 2, runsBat: 0, striker: first }
  ] as const)("separates penalties from completed runs on $extrasType ($extrasRuns extras, $runsBat bat)",
    ({ extrasType, extrasRuns, runsBat, striker }) => {
      const isLegal = extrasType === "bye" || extrasType === "leg_bye";
      const next = advanceState(opening, { ...dot, extrasType, extrasRuns, runsBat, isLegal });
      expect(next).toMatchObject({ legalBalls: Number(isLegal), runs: extrasRuns + runsBat });
      expect(generateBall(next, () => 0).ball.batter).toBe(striker);
    });

  it("replaces the dismissed striker at the correct end on the last ball of an over", () => {
    const { state } = generateBall({ ...opening, legalBalls: 5 }, () => 0.93);
    expect(generateBall(state, () => 0).ball).toMatchObject({ batter: second, nonStriker: third });
    const afterRunOut = advanceState(opening, { ...dot, runsBat: 1, isWicket: true, wicketType: "run_out" });
    expect(generateBall(afterRunOut, () => 0).ball).toMatchObject({ batter: second, nonStriker: third });
  });

  it("carries the free hit through wides and no-balls and consumes it on the next legal ball", () => {
    let state = advanceState({ ...opening, legalBalls: 5 }, noBall);
    for (const roll of [0.96, 0.99, 0.96]) {
      const next = generateBall(state, () => roll);
      expect(next.ball).toMatchObject({ freeHit: true, batter: first, ballInOver: 6, isLegal: false });
      state = next.state;
    }
    const protectedBall = generateBall(state, () => 0.93);
    expect(protectedBall.ball).toMatchObject({ freeHit: true, isWicket: false, wicketType: null });
    expect(protectedBall.state.wickets).toBe(0);
    expect(generateBall(protectedBall.state, () => 0.93).ball)
      .toMatchObject({ freeHit: false, batter: second, nonStriker: first, isWicket: true });
  });

  it("allows a run-out on a free hit and clears protection at a change of innings", () => {
    const state = advanceState(opening, noBall);
    const next = advanceState(state, { ...dot, freeHit: true, isWicket: true, wicketType: "run_out" });
    expect(next.wickets).toBe(1);
    expect(generateBall(next, () => 0).ball).toMatchObject({ batter: third, nonStriker: second, freeHit: false });
    const win = generateBall({ ...createInitialState(2), target: 1 }, () => 0.99);
    expect(generateBall(win.state, () => 0).ball).toMatchObject({ batter: first, nonStriker: second, freeHit: false });
  });
});

describe("generateBall", () => {
  it("uses the opposing squads, replaces each dismissed batter and resets the order next cycle", () => {
    let state = createInitialState();
    for (const innings of [1, 2, 3]) {
      const batting = squads[(innings - 1) % 2];
      const bowling = squads[innings % 2];
      expect(new Set(batting).size).toBe(11);
      expect(batting.some(player => bowling.includes(player))).toBe(false);
      const dismissed = new Set<string>();
      for (let wicket = 0; wicket < 10; wicket++) {
        const { ball, state: next } = generateBall(state, () => 0.93);
        expect(ball).toMatchObject({ innings, isWicket: true });
        expect(batting).toContain(ball.batter);
        expect(batting).toContain(ball.nonStriker);
        expect(ball.nonStriker).not.toBe(ball.batter);
        expect(dismissed.has(ball.nonStriker)).toBe(false);
        if (wicket === 0) expect([ball.batter, ball.nonStriker]).toEqual(batting.slice(0, 2));
        expect(bowling).toContain(ball.bowler);
        expect(dismissed.has(ball.batter)).toBe(false);
        dismissed.add(ball.batter);
        state = next;
      }
    }
  });

  it.each([0.96, 0.99])("can win with an illegal delivery at the last legal ball slot (%s)", roll => {
    const state = { ...createInitialState(2), legalBalls: 119, runs: 8, target: 9 };
    const next = generateBall(state, () => roll);
    expect(next.ball).toMatchObject({ isLegal: false, over: 19, ballInOver: 6 });
    expect(next.state.innings).toBe(3);
  });

  it("never assigns more than six legal balls to an over", () => {
    let state = createInitialState();
    const rng = createSeededRng(42);
    for (let i = 0; i < 1000; i++) {
      const next = generateBall(state, rng);
      expect(next.ball.ballInOver).toBeGreaterThanOrEqual(1);
      expect(next.ball.ballInOver).toBeLessThanOrEqual(6);
      expect(next.ball.ballInOver).toBe((state.legalBalls % 6) + 1);
      state = next.state;
    }
  });

  it("keeps a wide on the next legal ball number without advancing the over", () => {
    const state = { ...createInitialState(), legalBalls: 5 };
    const next = generateBall(state, () => 0.96);
    expect(next.ball).toMatchObject({ over: 0, ballInOver: 6, isLegal: false, extrasType: "wide" });
    expect(next.state.legalBalls).toBe(5);
    expect(generateBall(next.state, () => 0).ball.ballInOver).toBe(6);
  });

  it("ends innings one at exactly ten wickets", () => {
    const next = generateBall({ ...createInitialState(), wickets: 9 }, () => 0.93);
    expect(next.ball).toMatchObject({ innings: 1, isWicket: true });
    expect(next.state).toMatchObject({ innings: 2, wickets: 0, legalBalls: 0, target: 1 });
  });

  it("ends innings one at exactly twenty overs", () => {
    const next = generateBall({ ...createInitialState(), legalBalls: 119 }, () => 0);
    expect(next.ball).toMatchObject({ innings: 1, over: 19, ballInOver: 6, isLegal: true });
    expect(next.state).toMatchObject({ innings: 2, legalBalls: 0, target: 1 });
  });

  it("starts the next cycle at innings three and resets the over and target", () => {
    const next = generateBall({ ...createInitialState(), innings: 2, target: 1 }, () => 0.4);
    expect(next.ball).toMatchObject({ innings: 2, runsBat: 1 });
    expect(next.state).toEqual({ ...createInitialState(), innings: 3 });
    const third = generateBall(next.state, () => 0.4);
    expect(third.ball).toMatchObject({ innings: 3, over: 0, ballInOver: 1 });
    const fourth = generateBall({ ...third.state, legalBalls: 119 }, () => 0.4);
    expect(fourth.state).toMatchObject({ innings: 4, target: 3, legalBalls: 0 });
    const fifth = generateBall(fourth.state, () => 0.8);
    expect(fifth.state).toEqual({ ...createInitialState(), innings: 5 });
  });

  it("numbers each innings consecutively across multiple cycles", () => {
    const rng = createSeededRng(42);
    let state = createInitialState();
    const starts: number[] = [];
    for (let i = 0; i < 600; i++) {
      const next = generateBall(state, rng);
      if (next.ball.innings !== starts.at(-1)) {
        expect(next.ball).toMatchObject({ over: 0, ballInOver: 1 });
        starts.push(next.ball.innings);
      }
      state = next.state;
    }
    expect(starts.length).toBeGreaterThanOrEqual(5);
    expect(starts).toEqual(starts.map((_, index) => index + 1));
  });

  it("produces the same match from the same seed", () => {
    const play = (seed: number) => {
      let state = createInitialState();
      const rng = createSeededRng(seed);
      const balls = [];
      for (let i = 0; i < 250; i++) {
        const next = generateBall(state, rng);
        balls.push(next.ball);
        state = next.state;
      }
      return balls;
    };
    expect(play(27)).toEqual(play(27));
  });

  it("produces a balanced distribution over 600 legal balls for several seeds", () => {
    for (const seed of [1, 42, 2026]) {
      let state = createInitialState();
      const rng = createSeededRng(seed);
      const categories: string[] = [];
      let legal = 0;
      while (legal < 600) {
        const next = generateBall(state, rng);
        const ball = next.ball;
        categories.push(ball.extrasType === "wide" || ball.extrasType === "no_ball"
          ? ball.extrasType
          : ball.isWicket ? "wicket" : String(ball.runsBat));
        if (ball.isLegal) legal++;
        state = next.state;
      }

      const counts = new Map<string, number>();
      for (const category of categories) counts.set(category, (counts.get(category) ?? 0) + 1);
      for (const category of ["0", "1", "2", "4", "6", "wicket", "wide", "no_ball"]) {
        expect(counts.get(category) ?? 0, `seed ${seed}: ${category}`).toBeGreaterThan(0);
        expect((counts.get(category) ?? 0) / categories.length, `seed ${seed}: ${category} share`).toBeLessThan(0.5);
      }
      expect((counts.get("0") ?? 0) / categories.length).toBeGreaterThanOrEqual(0.25);
      expect((counts.get("0") ?? 0) / categories.length).toBeLessThanOrEqual(0.5);
      expect((counts.get("6") ?? 0) / categories.length).toBeLessThan(0.1);

      const observedSame = categories.slice(1).filter((category, i) => category === categories[i]).length
        / (categories.length - 1);
      const expectedSame = [...counts.values()].reduce((sum, count) => sum + (count / categories.length) ** 2, 0);
      expect(Math.abs(observedSame - expectedSame), `seed ${seed}: adjacent outcome correlation`).toBeLessThan(0.08);
    }
  });
});
