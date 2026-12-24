import { describe, expect, it } from "vitest";
import { createInitialState, createSeededRng, generateBall, squads } from "../src/simulator.js";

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
        expect(ball).toMatchObject({ innings, batter: batting[wicket], isWicket: true });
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
