import { Status } from "../../components/Status";
import type { MatchState } from "../../match/followDemo";
import { currentInnings, matchId } from "../../match/match";
import { matchName } from "../../match/matchName";
import { inningsLabel, outcome } from "../../match/presentation";
import { MatchSummary } from "./MatchSummary";

export function ScoreCard({ state, current }: { state: MatchState; current: ReturnType<typeof currentInnings> }) {
  const { innings, score } = current;
  const recent = state.balls.slice(-8);
  const last = recent.at(-1);
  const result = last && outcome(last);
  return (
    <section className="panel flex min-w-0 flex-col overflow-hidden" aria-labelledby="match-title">
      <div className="flex items-center justify-between px-4 pt-4 md:px-6 md:pt-5">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 id="match-title">{matchName(matchId)}</h1>
          <span className="text-sm font-medium text-muted">{inningsLabel(innings)}</span>
        </div>
        <Status connection={state.connection} />
      </div>
      <div className="grid flex-1 items-center gap-5 md:grid-cols-[1fr_44%] px-4 py-4 lg:px-6 lg:py-6">
        <div aria-live="polite" aria-atomic="true" className="flex flex-wrap items-center justify-between gap-2">
          <strong className="text-[clamp(2.25rem,6vw,3.75rem)] leading-none tracking-tighter max-md:text-[clamp(2.25rem,11vw,3.75rem)]">{score.runs}/{score.wickets}</strong>
          <div className="border-l border-rule pl-4 lg:pl-8">
            <p className="text-xl font-bold md:text-2xl">{score.overs}</p>
            <p className="text-xs font-medium text-muted">Overs</p>
          </div>
          <div>
            <p className="text-xl font-bold md:text-2xl">{current.currentRunRate.toFixed(2)}</p>
            <p className="text-xs font-medium text-muted">Run rate</p>
          </div>
        </div>
        <div className="over-strip border-rule max-md:border-t max-md:pt-3 md:border-l md:pl-5">
          <h2 className="mb-2 text-sm">Last 8 balls</h2>
          <ol className="grid grid-cols-8 justify-items-center gap-1">
            {recent.map(ball => {
              const { tone, mark, text } = outcome(ball);
              return <li key={ball.seq} className="badge" data-tone={tone} aria-label={inningsLabel(ball.innings) + ", " + text}>{mark}</li>;
            })}
            {Array.from({ length: 8 - recent.length }, (_, i) =>
              <li className="badge text-muted" aria-hidden="true" key={"empty" + i}>–</li>
            )}
          </ol>
        </div>
      </div>
      <MatchSummary current={current} />
      <div aria-label="Latest ball" className="flex min-h-14 flex-wrap items-center gap-x-2 md:gap-x-3 bg-mint px-4 py-2 text-sm md:px-6">
        <span className="text-xs font-bold tracking-wide text-pitch uppercase">Last ball</span>
        {last && result ? <>
          <strong>{last.innings !== innings && inningsLabel(last.innings) + " · "}{last.over}.{last.ballInOver}</strong>
          <strong data-tone={result.tone}>{result.text}</strong>
          <span className="text-muted max-md:w-full">{last.bowler} to {last.batter}</span>
        </> : <span>Waiting for the first ball…</span>}
      </div>
    </section>
  );
}

