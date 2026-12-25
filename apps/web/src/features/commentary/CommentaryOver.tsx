import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { computeScore, type Ball } from "../../match/match";
import { count, inningsLabel } from "../../match/presentation";
import { Delivery } from "./Delivery";
import { isHighlight, type FeedState, type Over } from "./groupOvers";

export function CommentaryOver({ group, active, commentary, latest, previousSeq, highlights }: {
  group: Over; active: boolean; commentary: FeedState["commentary"]; latest?: Ball;
  previousSeq: number; highlights: boolean;
}) {
  const [open, setOpen] = useState(false);
  const deliveriesId = useId();
  const { innings, over, deliveries } = group;
  const { runs, wickets } = computeScore(deliveries);
  const summary = <>
    <span>Over {over + 1}</span>
    <span className="ml-auto text-xs font-semibold text-muted">
      {count(runs, "run")}{wickets > 0 && <strong className="text-danger"> · {count(wickets, "wicket")}</strong>}
    </span>
  </>;
  return (
    <div>
      {active ? <h4 className="over-heading current-over">{summary}</h4> : (
        <h4>
          <button className="over-heading hover:bg-mint" aria-expanded={open} aria-controls={deliveriesId} onClick={() => setOpen(!open)}>
            <span className="sr-only">{inningsLabel(innings)}, </span>{summary}
            <ChevronDown aria-hidden="true" size={16} strokeWidth={1.75} className={open ? "rotate-180" : ""} />
          </button>
        </h4>
      )}
      <div id={deliveriesId} hidden={!active && !open}>
        {(active || open) && (
          <ol className="divide-y divide-rule">
            {(highlights ? deliveries.filter(isHighlight) : deliveries).map(ball => (
              <li key={ball.seq} data-arriving={ball.seq > previousSeq || undefined}>
                <Delivery ball={ball} line={commentary?.get(ball.seq)} featured={ball.seq === latest?.seq} />
              </li>
            ))}
          </ol>
        )}
      </div>
      {!active && !open && latest && deliveries.includes(latest) && (
        <Delivery ball={latest} line={commentary?.get(latest.seq)} featured />
      )}
    </div>
  );
}

