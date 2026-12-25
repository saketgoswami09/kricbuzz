import type { Ball } from "../../match/match";
import { count, deliveryOutcome } from "../../match/presentation";

export function Delivery({ ball, line, featured }: { ball: Ball; line?: string; featured: boolean }) {
  const { tone, mark, text } = deliveryOutcome(ball);
  const date = new Date(ball.createdAt);
  const time = Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(undefined, {
    hour: "2-digit", minute: "2-digit", second: "2-digit"
  }).format(date);
  return (
    <div aria-current={featured || undefined} className="delivery">
      <div className="min-w-0 wrap-anywhere">
        <div className="delivery-meta">
          {time && <time dateTime={ball.createdAt}>{time}</time>}
          <span className="delivery-chip">{ball.over}.{ball.ballInOver}</span>
          <span className="delivery-chip">Innings {ball.innings}</span>
          <span className="delivery-outcome" data-tone={tone} data-dismissal={tone === "wicket" ? ball.wicketType : undefined}>{mark} · {text}</span>
          {ball.freeHit && <span className="delivery-outcome" data-tone="free-hit">Free hit</span>}
        </div>
        <div className="delivery-players">
          <strong>{ball.bowler} to {ball.batter}</strong>
          {ball.extrasRuns > 0 && ball.runsBat > 0 && (
            <span className="text-xs font-semibold text-warning">{count(ball.extrasRuns, "extra")}</span>
          )}
        </div>
        {line && <p className="delivery-line">{line}</p>}
        {ball.nonStriker && <p className="mt-1 text-xs text-muted">Non-striker {ball.nonStriker}</p>}
        <span className="sr-only">#{ball.seq}</span>
      </div>
    </div>
  );
}

