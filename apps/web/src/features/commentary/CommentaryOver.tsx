import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { computeScore, type Ball } from "../../match/match";
import { count, inningsLabel } from "../../match/presentation";
import { Delivery } from "./Delivery";
import type { FeedState, Over } from "./groupOvers";

export function CommentaryOver({ group, active, commentary, latest, previousSeq, newest }: {
  group: Over; active: boolean; commentary: FeedState["commentary"]; latest?: Ball;
  previousSeq: number; newest: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { innings, over, deliveries } = group;
  const { runs, wickets } = computeScore(deliveries);
  const summary = <>
    <span>Over {over + 1}</span>
    <span className="ml-auto text-xs font-medium">
      {count(runs, "run")}{wickets > 0 && <strong className="text-danger"> · {count(wickets, "wicket")}</strong>}
    </span>
  </>;
  return (
    <div className="border-b border-rule">
      {active ? <h4 className="over-heading text-pitch">{summary}</h4> : (
        <h4>
          <button className="over-heading hover:bg-mint" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className="sr-only">{inningsLabel(innings)}, </span>{summary}
            <ChevronDown aria-hidden="true" size={16} strokeWidth={1.75} className={open ? "rotate-180" : ""} />
          </button>
        </h4>
      )}
      {active || open ? (
        <ol className="divide-y divide-rule">
          {deliveries.map(ball => (
            <li key={ball.seq} data-arriving={ball.seq > previousSeq || undefined} data-order={newest ? "newest" : "oldest"}>
              <Delivery ball={ball} line={commentary?.get(ball.seq)} featured={ball.seq === latest?.seq} />
            </li>
          ))}
        </ol>
      ) : latest && deliveries.includes(latest) && (
        <Delivery ball={latest} line={commentary?.get(latest.seq)} featured />
      )}
    </div>
  );
}

