import type { Ball, currentInnings } from "../../match/match";
import { outcome } from "../../match/presentation";

export function MatchContext({ current, balls }: {
  current: ReturnType<typeof currentInnings>; balls: readonly Ball[];
}) {
  const latest = balls.at(-1);
  // Delivery fields describe the ball just played, not the next active pair.
  const last = !current.result && latest?.innings === current.innings ? latest : undefined;
  return <aside className="match-context" aria-label="Live match context">
    {last && <section aria-labelledby="last-delivery-title">
      <h3 id="last-delivery-title">Last delivery</h3>
      <dl className="context-players">
        {last.batter && <div><dt>Facing</dt><dd>{last.batter}</dd></div>}
        {last.nonStriker && <div><dt>Non-striker</dt><dd>{last.nonStriker}</dd></div>}
      </dl>
      {last.bowler && <div className="context-bowler"><h3>Bowling</h3><p>{last.bowler}</p></div>}
    </section>}
    <section aria-labelledby="this-over-title">
      <h3 id="this-over-title">This over</h3>
      {current.over.length ? <ol aria-label="Current over deliveries" className="over-strip">
        {current.over.map(ball => {
          const { tone, mark, text } = outcome(ball);
          return <li key={ball.seq} className="badge" data-tone={tone}
            aria-label={`${ball.over}.${ball.ballInOver}: ${text}`}>{mark}</li>;
        })}
      </ol> : <p className="context-waiting">{current.result ? "Match complete" : "Waiting for the next delivery"}</p>}
    </section>
    {last && <p className="context-note">Players shown as recorded on the last ball.</p>}
  </aside>;
}
