import type { MatchState } from "../../match/followDemo";

export function Leaderboard({ leaderboard }: Pick<MatchState, "leaderboard">) {
  return (
    <section aria-labelledby="leaderboard-title" className="fan-leaderboard">
      <div className="match-panel-heading"><h2 id="leaderboard-title">Fan leaderboard</h2><span>Prediction points</span></div>
      <div className="text-sm">
        {leaderboard === "loading" ? (
          <p role="status" className="p-5 text-muted">Loading leaderboard…</p>
        ) : leaderboard === "error" ? (
          <p role="alert" className="p-5 text-danger">Couldn’t load the leaderboard.</p>
        ) : leaderboard.length === 0 ? (
          <p className="p-5 text-muted">No scored predictions yet.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            <table className="fan-leaderboard-table w-full table-fixed text-left" aria-label="Fan prediction standings">
              <thead className="sticky top-0 bg-mint text-xs text-muted">
                <tr>
                  <th className="w-16 py-3 pl-4 font-medium">Rank</th>
                  <th className="font-medium">Fan</th>
                  <th className="w-20 pr-4 text-right font-medium">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {leaderboard.map(({ userId, name, points }, index) => (
                  <tr key={userId}>
                    <td className="py-3 pl-4 text-muted">{index + 1}</td>
                    <th scope="row" className="wrap-anywhere font-medium">{name}</th>
                    <td className="pr-4 text-right font-semibold text-pitch">{points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

