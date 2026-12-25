import { Status } from "../../components/Status";
import { ArrowRight } from "lucide-react";
import type { MatchState } from "../../match/followDemo";
import { currentInnings, matchId } from "../../match/match";
import { matchName } from "../../match/matchName";
import { inningsLabel } from "../../match/presentation";

export function MatchList({
  state,
  current,
  open,
}: {
  state: MatchState;
  current: ReturnType<typeof currentInnings>;
  open: () => void;
}) {
  const { innings, score } = current;
  return (
    <section
      aria-labelledby="matches-title"
      className="mx-auto max-w-2xl px-3 py-4"
    >
      <h1 id="matches-title" className="mb-4">
        Matches
      </h1>
      <div className="space-y-3">
        {(state.matches?.length ? state.matches : [matchId]).map((id) =>
          id === matchId ? (
            <button
              key={id}
              className="w-full rounded-xl border border-rule bg-white p-5 text-left hover:border-grass"
              onClick={open}
            >
              <span className="flex items-center justify-between font-bold">
                {matchName(id)}
                <Status connection={state.connection} />
              </span>
              <span className="mt-3 flex items-baseline gap-2 border-t border-rule pt-3 text-sm text-muted">
                {current.battingTeam} · {inningsLabel(innings)}
                <strong className="ml-auto text-2xl text-ink">
                  {score.runs}/{score.wickets}
                </strong>
                {score.overs} overs
              </span>
              <span className="mt-3 block text-sm font-semibold text-pitch">
                Open match centre{" "}
                <ArrowRight aria-hidden="true" size={16} className="inline" />
              </span>
            </button>
          ) : (
            <a
              key={id}
              className="block rounded-xl border border-rule bg-white p-5 font-bold hover:border-grass"
              href={"?match=" + encodeURIComponent(id)}
            >
              {matchName(id)}{" "}
              <ArrowRight
                aria-hidden="true"
                size={18}
                className="float-right text-pitch"
              />
            </a>
          ),
        )}
      </div>
    </section>
  );
}
