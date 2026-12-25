import { Info, X } from "lucide-react";
import { useState } from "react";
import { demoTeams } from "../../../../server/src/matchState";
import { labels } from "../../components/Status";
import type { MatchState } from "../../match/followDemo";
import { currentInnings, matchId } from "../../match/match";
import { matchName } from "../../match/matchName";
import { count, inningsLabel, outcome } from "../../match/presentation";
import mumbaiCrest from "../../assets/mumbai-mariners.svg";
import delhiCrest from "../../assets/delhi-falcons.svg";
import { imageFor } from "../../assets/images";

const crests = new Map([
  [demoTeams.team1, imageFor("mumbai-mariners") ?? mumbaiCrest],
  [demoTeams.team2, imageFor("delhi-falcons") ?? delhiCrest]
]);

export function SplitBar({ labels, values, description }: {
  labels: string[];
  values: number[];
  description: string;
}) {
  const total = values.reduce((sum, n) => sum + n, 0);
  return <div role="group" aria-label={description} className="fixture-split">
    {labels.map((label, i) => <div key={label}>
      <strong>{total ? Number((100 * values[i] / total).toFixed(1)) + "%" : "–"}</strong>
      <span>{label}</span>
    </div>)}
    <div className="fixture-bar" aria-hidden="true">
      {values.map((value, i) => <span key={labels[i]} style={{ flexGrow: value }} />)}
    </div>
  </div>;
}

export function ScoreCard({ state, current }: { state: MatchState; current: ReturnType<typeof currentInnings> }) {
  const [expanded, setExpanded] = useState(false);
  const { innings, target, runsNeeded, ballsRemaining, requiredRunRate, result, inningsScores } = current;
  // The simulator has advanced on the last ball, but the completed pair is still on screen.
  const shownInnings = result ? inningsScores[1].innings : innings;
  const runRate = result ? inningsScores[1].score.runRate : current.currentRunRate;
  const recent = state.balls.slice(-8).map(ball => ({ ball, ...outcome(ball) }));
  const last = recent.at(-1);
  const wickets = recent.filter(item => item.tone === "wicket").length;
  const dots = recent.filter(item => item.tone === "dot").length;
  const scoring = recent.length - dots - wickets;

  const rates = [
    { label: "Target", value: target },
    { label: "CRR", value: (result ? inningsScores[1].score : current.score).legalBalls ? runRate.toFixed(2) : null },
    { label: "RRR", value: result ? null : requiredRunRate?.toFixed(2) }
  ];

  let summary = count(ballsRemaining, "ball") + " remaining";
  if (result?.type === "win") {
    summary = result.winner + " · Won by " + ("runs" in result ? count(result.runs, "run") : count(result.wickets, "wicket"));
  } else if (result) {
    summary = "Match tied";
  } else if (runsNeeded !== null) {
    summary = `Need ${count(runsNeeded, "run")} in ${count(ballsRemaining, "ball")}`;
  }

  return <>
    <div className="match-intro">
      <p className="match-eyebrow">Match centre / T20 <span>{matchName(matchId)}{matchId === "demo" && " · Simulated cricket"}</span></p>
      <h1 id="match-title">{inningsScores.map(side => side.battingTeam).join(" vs ")}</h1>
    </div>
    <section className="fixture-card pinned-match" aria-current="true" aria-labelledby="match-title">
      <div className="fixture-meta">
        <span role="status" className="status" data-state={state.connection}>
          <span className={state.connection === "live" ? "motion-safe:animate-pulse" : ""} />
          {labels[state.connection]}
        </span>
        <span className="fixture-innings">{inningsLabel(shownInnings)}</span>
        <button className="fixture-info" aria-label="Match details" aria-expanded={expanded}
          title={expanded ? "Hide recent balls" : "Show recent balls and commentary"}
          aria-controls="delivery-details" onClick={() => setExpanded(!expanded)}>
          {expanded ? <X size={17} /> : <Info size={16} />}
        </button>
      </div>
      <div className="fixture-teams live-teams">
        {inningsScores.map(side => {
          const active = side.innings === shownInnings;
          const score = active && !result ? current.score : side.score;
          const crest = crests.get(side.battingTeam);
          return <div key={side.innings} role="group" aria-label={side.battingTeam + " score"} data-active={active}>
            <div className="team-heading">
              {crest ? <img src={crest} alt="" width="26" height="26" /> : <span />}
              <span className="wrap-anywhere">{side.battingTeam}</span>
            </div>
            {side.innings > shownInnings ? <p className="team-waiting">Yet to bat</p> : <div className="team-score">
              <strong>{score.runs}/{score.wickets}</strong>
              <span aria-label={"Overs: " + score.overs}>({score.overs} overs)</span>
            </div>}
            <p className="team-state">{active && !result ? "Batting" : side.innings < shownInnings || result ? "Innings complete" : "Bowling"}</p>
          </div>;
        })}
      </div>
      <div className="score-footer">
        <p className="fixture-summary">{summary}</p>
        <dl className="fixture-rates">
          {rates.filter(rate => rate.value != null).map(({ label, value }) => <div key={label} role="group" aria-label={label + " " + value}>
            <dt><abbr title={label === "CRR" ? "Current run rate" : label === "RRR" ? "Required run rate" : "Chase target"}>{label}</abbr></dt>
            <dd>{value}</dd>
          </div>)}
        </dl>
      </div>
    </section>
    <div hidden={!expanded} id="delivery-details" className="fixture-details text-sm">
      <div>
        <p className="mb-1 font-semibold">{recent.length ? "Last " + count(recent.length, "ball") : "Recent balls"}</p>
        <ol className="flex flex-wrap gap-1.5" aria-label="Recent balls">
          {recent.map(({ ball, tone, text, mark }) =>
            <li key={ball.seq} aria-label={inningsLabel(ball.innings) + ", " + text}
              className="badge size-6 text-xs" data-tone={tone}>{mark}</li>)}
        </ol>
      </div>
      <SplitBar labels={["Scoring", "Dots", "Wickets"]} values={[scoring, dots, wickets]}
        description={`${scoring} scoring, ${count(dots, "dot")}, ${count(wickets, "wicket")}`} />
      <div aria-live="polite" aria-label="Latest ball" className="wrap-anywhere leading-snug">
        {last ? <>
          <strong>{last.ball.over}.{last.ball.ballInOver} · {last.text}</strong>
          <p>{state.commentary?.get(last.ball.seq) ?? `${last.ball.bowler} to ${last.ball.batter}`}</p>
        </> : "Waiting for the first ball…"}
      </div>
    </div>
  </>;
}
