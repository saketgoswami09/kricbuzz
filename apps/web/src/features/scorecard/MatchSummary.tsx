import { currentInnings } from "../../match/match";
import { count } from "../../match/presentation";

export function MatchSummary({ current }: { current: ReturnType<typeof currentInnings> }) {
  const { result, target, runsNeeded, ballsRemaining, requiredRunRate, inningsScores } = current;
  return (
    <div className="border-t border-rule px-4 py-3 text-sm md:px-6" aria-live="polite">
      <div className="grid grid-cols-2 gap-3">
        {inningsScores.map(({ innings, battingTeam, score }) => (
          <div key={innings}>
            <p className="font-semibold">{battingTeam}</p>
            <p className="text-muted">
              <strong className="text-ink">{score.runs}/{score.wickets}</strong> · {score.overs} overs
            </p>
          </div>
        ))}
      </div>
      {result ? (
        <p className="mt-2 font-bold text-pitch">
          {result.type === "tie" ? "Match tied" : `${result.winner} won by ${
            "runs" in result ? count(result.runs, "run") : count(result.wickets, "wicket")
          }`}
        </p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-muted">
          <span>{current.battingTeam} batting · {current.bowlingTeam} bowling</span>
          {target !== null && <strong className="text-ink">Target {target}</strong>}
          <span>
            {runsNeeded !== null && `${count(runsNeeded, "run")} needed from `}
            {count(ballsRemaining, "ball")}{runsNeeded === null && " remaining"}
          </span>
          {requiredRunRate !== null && <span>Required rate {requiredRunRate.toFixed(2)}</span>}
        </div>
      )}
    </div>
  );
}

