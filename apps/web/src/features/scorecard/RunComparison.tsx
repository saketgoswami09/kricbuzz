import { useMemo } from "react";
import type { Ball, currentInnings } from "../../match/match";
import { count } from "../../match/presentation";
import { teamCode } from "./CountryFlag";

// Keep only the current pair. Older simulations can reuse innings numbers.
function series(history: readonly Ball[], first: number) {
  let end = history.length;
  function take(innings: number) {
    const stop = end;
    while (end && history[end - 1].innings === innings) end--;
    const runs = [0];
    for (let i = end; i < stop; i++) {
      const ball = history[i];
      const total = runs[runs.length - 1] + ball.runsBat + ball.extrasRuns;
      if (ball.isLegal) runs.push(total);
      else runs[runs.length - 1] = total;
    }
    return stop > end ? runs : [];
  }
  const second = take(first + 1);
  return [take(first), second];
}

export function RunComparison({ balls, current }: {
  balls: readonly Ball[];
  current: ReturnType<typeof currentInnings>;
}) {
  const [first, second] = current.inningsScores;
  const scores = useMemo(() => series(balls, first.innings), [balls, first.innings]);
  const [opening, chase] = scores;
  if (!opening.length) return null;
  const legal = chase.length - 1;
  const maxBalls = Math.max(opening.length - 1, legal);
  const maxOvers = Math.max(4, Math.ceil(maxBalls / 24) * 4);
  const ceiling = Math.max(20, Math.ceil(Math.max(opening.at(-1)!, chase.at(-1) ?? 0) / 20) * 20);
  const x = (n: number) => n * 100 / (maxOvers * 6);
  const y = (runs: number) => 100 - runs * 100 / ceiling;
  const teams = [first.battingTeam, second.battingTeam];
  let heading = "Run comparison";
  let detail = "First innings";
  if (current.result) {
    heading = current.result.type === "tie" ? "Match tied" : current.result.winner + " won";
    detail = "Final scores";
  } else if (legal >= 0 && legal < opening.length) {
    const difference = chase[legal] - opening[legal];
    heading = difference === 0 ? "Scores level"
      : teams[Number(difference > 0)] + " ahead by " + count(Math.abs(difference), "run");
    detail = "after " + count(legal, "legal ball") + " each";
  } else if (legal >= opening.length) {
    detail = "First innings ended earlier";
  } else if (current.target !== null) {
    detail = "Chase about to start";
  }

  return <figure className="run-chart" aria-label="Runs by over">
    <figcaption>
      <strong>{heading}</strong>
      <small>{detail}</small>
    </figcaption>
    <div className="run-plot" aria-hidden="true">
      {[ceiling, ceiling / 2, 0].map(value => <span className="run-tick" key={value}
        style={{ top: y(value) + "%" }}>{value}</span>)}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d="M0 0H100 M0 50H100 M0 100H100" stroke="#ffffff30" vectorEffect="non-scaling-stroke" />
        {scores.map((runs, i) => runs.length > 0 && <polyline key={i} data-side={i}
          points={runs.map((value, n) => x(n) + "," + y(value)).join(" ")}
          fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"
          strokeLinecap="round" vectorEffect="non-scaling-stroke" />)}
      </svg>
      {scores.map((runs, i) => runs.length > 0 && <i key={i} data-side={i}
        style={{ left: x(runs.length - 1) + "%", top: y(runs.at(-1)!) + "%" }} />)}
      <div className="over-axis">{[0, 1, 2, 3, 4].map(i =>
        <span key={i}>{i * maxOvers / 4}{i === 4 && " ov"}</span>)}</div>
    </div>
    <div className="run-key">{teams.map((name, i) =>
      <span key={i} data-side={i}>{teamCode(name)}</span>)}</div>
  </figure>;
}
