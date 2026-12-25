import type { Ball, currentInnings } from "../../match/match";

export function BattingCard({ current, balls }: {
  current: ReturnType<typeof currentInnings>;
  balls: readonly Ball[];
}) {
  // Walk only the latest contiguous innings pair, even when old demos reuse innings numbers.
  let end = balls.length;
  const cards = current.inningsScores.slice().reverse().map(({ innings, battingTeam, score }) => {
    let start = end;
    while (start && balls[start - 1].innings === innings) start--;
    const batters = new Map<string, { runs: number; fours: number; sixes: number }>();
    let extras = 0;
    for (let i = start; i < end; i++) {
      const { batter, runsBat, extrasRuns } = balls[i];
      const row = batters.get(batter) ?? { runs: 0, fours: 0, sixes: 0 };
      row.runs += runsBat;
      if (runsBat === 4) row.fours++;
      if (runsBat === 6) row.sixes++;
      batters.set(batter, row);
      extras += extrasRuns;
    }
    end = start;
    return (
      <section key={innings} className="p-4 text-sm">
        <h2 className="flex flex-wrap justify-between gap-2 text-base">
          {battingTeam}<span>{score.runs}/{score.wickets} · {score.overs} overs</span>
        </h2>
        {batters.size ? (
          <table aria-label={battingTeam + " batting"} className="mt-3 w-full text-right [&_tr]:border-b [&_tr]:border-rule [&_th]:py-2">
            <thead className="text-muted"><tr><th className="text-left">Batter</th><th>Runs</th><th>4s</th><th>6s</th></tr></thead>
            <tbody>
              {[...batters].map(([name, row]) => (
                <tr key={name}><th scope="row" className="text-left font-medium wrap-anywhere">{name}</th>
                  <td className="font-bold">{row.runs}</td><td>{row.fours}</td><td>{row.sixes}</td>
                </tr>
              ))}
              <tr><th scope="row" className="text-left font-medium">Extras</th><td>{extras}</td><td colSpan={2} /></tr>
            </tbody>
          </table>
        ) : <p className="mt-2 text-muted">{innings > current.innings ? "Yet to bat" : "No deliveries yet"}</p>}
      </section>
    );
  });
  return <div className="divide-y divide-rule">{cards.reverse()}</div>;
}
