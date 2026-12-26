import type { Ball } from "../../match/match";
import { count, deliveryOutcome, inningsLabel } from "../../match/presentation";

const clock = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function Delivery({ ball, line, featured }: { ball: Ball; line?: string; featured: boolean }) {
  const { tone, mark, text } = deliveryOutcome(ball);
  const date = new Date(ball.createdAt);
  const players = `${ball.bowler} to ${ball.batter}`;
  const repeatsPlayers = line?.startsWith(players + ",");
  const description = repeatsPlayers ? line?.slice(players.length) : line;
  return (
    <div aria-current={featured || undefined} className="delivery">
      <span className="delivery-number">{ball.over}.{ball.ballInOver}</span>
      <span className="badge size-6 text-xs" data-tone={tone}
        data-dismissal={tone === "wicket" ? ball.wicketType : undefined} aria-hidden="true">{mark}</span>
      <div className="delivery-copy">
        {featured && <span className="latest-label">Latest commentary</span>}
        <div className="delivery-event">
          <span data-tone={tone}>{text}<span className="delivery-batter-mobile"> · {ball.batter}</span></span>
          {ball.freeHit && <span data-tone="free-hit">Free hit</span>}
          {ball.extrasRuns > 0 && ball.runsBat > 0 && <span>{count(ball.extrasRuns, "extra")}</span>}
        </div>
        <strong className="delivery-players">{players}</strong>
        {description && <>
          {!repeatsPlayers && " · "}
          <span className="delivery-line">{description}</span>
        </>}
        {ball.nonStriker && <span className="delivery-partner">Non-striker {ball.nonStriker}</span>}
      </div>
      {!Number.isNaN(date.getTime()) && <time className="delivery-time-desktop" dateTime={ball.createdAt}>{clock.format(date)}</time>}
      <details className="delivery-details-mobile">
        <summary>Delivery details</summary>
        {ball.nonStriker && <p>Non-striker {ball.nonStriker}</p>}
        {!Number.isNaN(date.getTime()) && <time dateTime={ball.createdAt}>{clock.format(date)}</time>}
      </details>
      <span className="sr-only"> {inningsLabel(ball.innings)} · <span>#{ball.seq}</span></span>
    </div>
  );
}

