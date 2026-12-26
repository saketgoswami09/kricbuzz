import type { Ball, currentInnings } from "../../match/match";
import { battingCards } from "./battingCards";

export function BattingCard({ current, balls }: {
  current: ReturnType<typeof currentInnings>;
  balls: readonly Ball[];
}) {
  const cards = battingCards(current, balls);
  return <div className="scorecard-panel">
    <div className="match-panel-heading"><h2>Match scorecard</h2><span>T20</span></div>
    {cards.map(({ innings, battingTeam, score, batters, extras }) => (
      <section key={innings} className="scorecard-innings p-4 text-sm">
        <h3 className="scorecard-team-heading flex flex-wrap justify-between gap-2 text-base font-semibold">
          {battingTeam}<span>{score.runs}/{score.wickets} · {score.overs} overs</span>
        </h3>
        {batters.length ? (
          <table aria-label={battingTeam + " batting"} className="scorecard-table mt-3 w-full text-right [&_tr]:border-b [&_tr]:border-rule [&_th]:py-2">
            <thead className="text-muted"><tr><th scope="col" className="text-left">Batter</th><th scope="col">Runs</th><th scope="col">4s</th><th scope="col">6s</th></tr></thead>
            <tbody>
              {batters.map(({ name, ...row }) => (
                <tr key={name}><th scope="row" className="text-left font-medium wrap-anywhere">{name}</th>
                  <td className="font-bold">{row.runs}</td><td>{row.fours}</td><td>{row.sixes}</td>
                </tr>
              ))}
              <tr><th scope="row" className="text-left font-medium">Extras</th><td>{extras}</td><td colSpan={2} /></tr>
            </tbody>
          </table>
        ) : <p className="mt-2 text-muted">{innings > current.innings ? "Yet to bat" : "No deliveries yet"}</p>}
      </section>
    ))}
    <p className="scorecard-data-note">Runs and boundaries from recorded deliveries.</p>
  </div>;
}
