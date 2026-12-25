import { Gauge, Target, TrendingUp } from "lucide-react";
import { demoTeams } from "../../../../server/src/matchState";
import { labels } from "../../components/Status";
import type { MatchState } from "../../match/followDemo";
import { currentInnings, matchId } from "../../match/match";
import { matchName } from "../../match/matchName";
import { count, inningsLabel, outcome } from "../../match/presentation";
import mumbaiCrest from "../../assets/mumbai-mariners.svg";
import delhiCrest from "../../assets/delhi-falcons.svg";
import batIcon from "../../assets/bat.svg";
import ballIcon from "../../assets/ball.svg";
import headerBackground from "../../assets/header-bg.svg";

const crests: Record<string, string> = {
  [demoTeams.team1]: mumbaiCrest,
  [demoTeams.team2]: delhiCrest
};

function CricketIcon({ icon, label }: { icon: string; label: string }) {
  return <span role="img" aria-label={label} className="inline-block size-4 shrink-0 bg-current"
    style={{ maskImage: `url(${icon})`, maskSize: "contain", maskRepeat: "no-repeat", maskPosition: "center" }} />;
}

function Crest({ team }: { team: string }) {
  const src = crests[team];
  return src ? <img src={src} alt="" width="36" height="36" className="size-9 shrink-0" /> : null;
}

export function ScoreCard({ state, current }: { state: MatchState; current: ReturnType<typeof currentInnings> }) {
  const { innings, target, runsNeeded, ballsRemaining, requiredRunRate, result } = current;
  const recent = state.balls.slice(-8);
  const last = recent.at(-1);
  const lastOutcome = last && outcome(last);
  // After a chase ends, the active score has reset while the completed pair remains visible.
  const battingTeam = result ? current.inningsScores[1].battingTeam : current.battingTeam;
  const bowlingTeam = result ? current.inningsScores[0].battingTeam : current.bowlingTeam;
  const battingScore = result ? current.inningsScores[1].score : current.score;
  const bowlingSide = current.inningsScores.find(side => side.battingTeam === bowlingTeam);
  const bowlingHasBatted = !!bowlingSide && (result || target !== null);
  const commentary = last && state.commentary?.get(last.seq);
  const margin = result?.type === "win" ? ("runs" in result ? count(result.runs, "run") : count(result.wickets, "wicket")) : null;

  return (
    <section className="panel min-w-0 overflow-hidden tabular-nums" aria-labelledby="match-title">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-cover bg-center px-4 py-4 md:px-6"
        style={{ backgroundImage: `url(${headerBackground})` }}>
        <div className="min-w-0">
          <h1 id="match-title" className="text-lg leading-snug md:text-xl">{matchName(matchId)}</h1>
          <p className="mt-1 text-sm text-muted">{inningsLabel(result ? current.inningsScores[1].innings : innings)}</p>
        </div>
        <span role="status" className="status" data-state={state.connection}>
          <span className={`size-1.5 rounded-full bg-current ${state.connection === "live" ? "motion-safe:animate-pulse" : ""}`} />
          {labels[state.connection]}
        </span>
      </div>

      <div className="space-y-5 px-4 py-5 md:px-6 md:py-6">
        <div aria-label={battingTeam + " score"}>
          <div className="flex min-w-0 items-center gap-3">
            <Crest team={battingTeam} />
            <div className="min-w-0">
              <p className="break-words font-bold">{battingTeam}</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-muted">
                <CricketIcon icon={batIcon} label="Batting" /> Batting
                {result?.type === "win" && result.winner === battingTeam && <span className="text-pitch">· Winner</span>}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <strong className="text-[clamp(2.75rem,9vw,4rem)] leading-none tracking-tighter">{battingScore.runs}/{battingScore.wickets}</strong>
            <span className="text-sm font-semibold text-muted">{battingScore.overs} overs</span>
          </div>
        </div>

        {result ? <p className="font-bold text-pitch">{result.type === "tie" ? "Match tied" : `Won by ${margin}`}</p>
          : runsNeeded !== null && <p className="font-bold text-pitch">Need {count(runsNeeded, "run")} in {count(ballsRemaining, "ball")}</p>}

        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
          {target !== null && <span className="inline-flex items-center gap-1.5"><Target size={16} aria-label="Target" /> <span className="font-semibold text-ink">Target {target}</span></span>}
          <span className="inline-flex items-center gap-1.5"><Gauge size={16} aria-label="Current run rate" /> <span>CRR <strong className="text-ink">{(result ? battingScore.runRate : current.currentRunRate).toFixed(2)}</strong></span></span>
          {requiredRunRate !== null && !result && <span className="inline-flex items-center gap-1.5"><TrendingUp size={16} aria-label="Required run rate" /> <span className="font-semibold text-ink">RRR {requiredRunRate.toFixed(2)}</span></span>}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-3 border-t border-rule pt-4">
          <Crest team={bowlingTeam} />
          <div className="min-w-0 flex-1">
            <p className="break-words font-semibold">{bowlingTeam}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
              <CricketIcon icon={ballIcon} label="Bowling" /> Bowling
              {result?.type === "win" && result.winner === bowlingTeam && <span className="font-semibold text-pitch">· Winner</span>}
            </p>
          </div>
          {bowlingHasBatted && bowlingSide && <p className="text-right text-sm font-semibold">
            {bowlingSide.score.runs}/{bowlingSide.score.wickets} <span className="font-normal text-muted">({bowlingSide.score.overs})</span>
          </p>}
          {!bowlingHasBatted && <span className="text-sm text-muted">Yet to bat</span>}
        </div>

        <div className="border-t border-rule pt-4">
          <h2 className="mb-3 text-sm">Last 8 balls</h2>
          <ol className="flex flex-wrap gap-2">
            {recent.map(ball => {
              const { tone, mark, text } = outcome(ball);
              const color = tone === "four" ? "bg-four text-white" : tone === "six" ? "bg-six text-white" :
                tone === "wicket" ? "bg-danger text-white" :
                ball.extrasType === "wide" || ball.extrasType === "no_ball" ? "bg-amber-50 text-warning" : "bg-canvas text-ink";
              return <li key={ball.seq} className={`grid size-8 place-items-center rounded-full text-sm font-bold ${color}`}
                aria-label={inningsLabel(ball.innings) + ", " + text}>{mark}</li>;
            })}
            {!recent.length && <li className="text-sm text-muted">No deliveries yet</li>}
          </ol>
        </div>
      </div>

      <div aria-live="polite" aria-label="Latest ball" className="flex min-h-14 flex-wrap items-center gap-x-2 gap-y-1 bg-mint px-4 py-3 text-sm md:px-6">
        <span className="text-xs font-bold uppercase tracking-wide text-pitch">Last ball</span>
        {last && lastOutcome ? <>
          <strong>{last.innings !== innings && inningsLabel(last.innings) + " · "}{last.over}.{last.ballInOver}</strong>
          <strong data-tone={lastOutcome.tone}>{lastOutcome.text}</strong>
          <span className="min-w-0 break-words text-muted">{commentary ?? `${last.bowler} to ${last.batter}`}</span>
        </> : <span>Waiting for the first ball…</span>}
      </div>
    </section>
  );
}
