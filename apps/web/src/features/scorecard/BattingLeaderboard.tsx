import type { Ball, currentInnings } from "../../match/match";
import { battingCards } from "./battingCards";

export function BattingLeaderboard({ current, balls }: {
  current: ReturnType<typeof currentInnings>; balls: readonly Ball[];
}) {
  const rows = battingCards(current, balls).flatMap(({ innings, battingTeam, batters }) =>
    batters.map(batter => ({ ...batter, innings, team: battingTeam }))
  ).sort((a, b) => b.runs - a.runs);
  return <section className="batting-leaderboard" aria-labelledby="batting-leaderboard-title">
    <div className="match-panel-heading"><h2 id="batting-leaderboard-title">Batting leaderboard</h2><span>Ranked by runs</span></div>
    {rows.length ? <table className="batting-leaderboard-table" aria-label="Batting leaders for the displayed match cycle">
      <thead><tr><th scope="col">Rank</th><th scope="col">Batter</th><th scope="col">Runs</th><th scope="col">4s</th></tr></thead>
      <tbody>{rows.map((row, index) => <tr key={`${row.innings}:${row.name}`}>
        <td>{String(index + 1).padStart(2, "0")}</td>
        <th scope="row">{row.name}<span>{row.team}</span></th>
        <td>{row.runs}</td><td>{row.fours}</td>
      </tr>)}</tbody>
    </table> : <p className="batting-leaderboard-empty">Batting figures will appear after the first delivery.</p>}
    <p className="scorecard-data-note">Runs and fours from the displayed innings.</p>
  </section>;
}
