import { useState } from "react";
import { Account } from "./Account";
import { AskMatch } from "./AskMatch";
import { ChatComposer } from "./ChatComposer";
import { sessionToken } from "./auth";
import { PredictionPanel } from "./PredictionPanel";
import type { MatchState } from "./followDemo";
import { computeScore, currentInnings, type Ball } from "./match";

const labels = {
  replaying: "Replaying", loading: "Loading", error: "Unavailable", connecting: "Connecting",
  live: "Live", disconnected: "Disconnected", reconnecting: "Reconnecting"
};

function Header({ connection }: Pick<MatchState, "connection">) {
  return (
    <header className="sticky top-0 z-10">
      <div className="wrap flex items-center justify-between gap-2 py-5 sm:py-7">
        <div className="flex items-center gap-2 text-xl font-bold tracking-tight sm:text-2xl">
          <svg width="36" height="32" viewBox="0 0 40 34" fill="none" aria-hidden="true">
            <path d="M2 10h17L8 14zM0 18h14l-9 4zM5 26h13l-5 3z" fill="#8cafff"/>
            <circle cx="24" cy="17" r="15" fill="#536aff"/>
            <path d="M10 22q19 1 20-19M13 26Q32 26 34 6" stroke="white" strokeWidth="2"/>
            <path d="M11 24Q30 24 32 4" stroke="white" strokeDasharray="2 2"/>
          </svg>
          <span>Krikbuzz <span className="text-indigo-300">Live</span></span>
        </div>
        <span role="status" className="status" data-state={connection}>
          <span className="size-2 rounded-full bg-current" />{labels[connection]}
        </span>
      </div>
    </header>
  );
}

const extraNames = { none: "", no_ball: "No ball", wide: "Wide", bye: "Bye", leg_bye: "Leg bye" };

function outcome(ball: Ball) {
  const { runs, wickets } = computeScore([ball]);
  const total = runs === 1 ? "1 run" : runs + " runs";
  const extra = extraNames[ball.extrasType];
  if (wickets) {
    const kind = ball.wicketType?.replace("_", " ");
    return { tone: "wicket", mark: "W", text: ["Wicket", kind, extra, runs && total].filter(Boolean).join(" · ") };
  }
  if (extra) {
    const mark = { wide: "Wd", no_ball: "Nb", bye: "B", leg_bye: "Lb", none: "" }[ball.extrasType];
    return { tone: "extra", mark, text: extra + " · " + total };
  }
  const tone = runs === 6 ? "six" : runs === 4 ? "four" : runs ? "run" : "dot";
  return { tone, mark: runs, text: runs ? total : "Dot ball" };
}

function inningsLabel(innings: number) {
  const suffix = innings % 100 >= 11 && innings % 100 <= 13
    ? "th"
    : ["th", "st", "nd", "rd"][innings % 10] ?? "th";
  return `${innings}${suffix} innings`;
}

function ScoreCard({ innings, score, over }: ReturnType<typeof currentInnings>) {
  const remaining = 6 - score.legalBalls % 6;
  return (
    <section className="score-card" aria-labelledby="match-title">
      <div className="score px-5 py-6 sm:px-9 sm:py-8">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 id="match-title" className="text-lg font-semibold sm:text-2xl">Demo match</h1>
          <span className="border-l border-white/30 pl-3 text-sm text-blue-100 sm:text-base">
            {inningsLabel(innings)}
          </span>
        </div>
        <div aria-live="polite" aria-atomic="true" className="my-3 flex flex-wrap items-baseline gap-x-3 sm:my-4">
          <strong className="text-[clamp(2.25rem,12vw,4.5rem)] leading-none tracking-tight">
            {score.runs}/{score.wickets}
          </strong>
          <span className="text-sm text-blue-100 sm:text-xl">{score.overs} overs</span>
        </div>
        <p className="text-sm text-blue-200 sm:text-base">
          Run rate <strong className="ml-1 font-semibold text-white">{score.runRate.toFixed(2)}</strong>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/10 px-5 py-4 sm:gap-x-6 sm:px-9">
        <h2 className="w-full text-sm font-medium text-blue-100 min-[30rem]:w-auto sm:text-base">This over</h2>
        <ul className="flex flex-wrap gap-1.5 sm:gap-2">
          {over.map(ball => {
            const { tone, mark, text } = outcome(ball);
            return <li key={ball.seq} className="badge" data-tone={tone} aria-label={text}>{mark}</li>;
          })}
          {Array.from({ length: remaining }, (_, i) =>
            <li className="badge border border-dashed border-blue-200/35" aria-hidden="true" key={"empty" + i} />
          )}
        </ul>
      </div>
    </section>
  );
}

function Delivery({ ball, boundary }: { ball: Ball; boundary: boolean }) {
  const { tone, mark, text } = outcome(ball);
  return (
    <li>
      {boundary && <h3 className="bg-indigo-400/10 px-4 py-2 text-sm text-indigo-200">{inningsLabel(ball.innings)}</h3>}
      <div className="flex items-center gap-3 px-3 py-3.5 sm:gap-5 sm:px-6 sm:py-4">
        <span className="w-7 shrink-0 text-center text-sm font-medium text-slate-300 sm:w-10 sm:text-base">
          <span className="sr-only">Innings {ball.innings}, delivery </span>{ball.over}.{ball.ballInOver}
        </span>
        <span className="badge shrink-0" data-tone={tone} aria-hidden="true">{mark}</span>
        <div className="min-w-0 grow text-sm sm:text-base">
          <p className="font-semibold" data-tone={tone}>{text}</p>
          <p className="mt-0.5 text-xs wrap-anywhere text-slate-400 sm:text-sm">
            {ball.bowler} to {ball.batter}
          </p>
        </div>
        <span className="text-xs text-slate-400 sm:text-sm">#{ball.seq}</span>
      </div>
    </li>
  );
}

const pageSize = 30;

function BallFeed({ balls, innings }: Pick<MatchState, "balls"> & { innings: number }) {
  const [newest, setNewest] = useState(true);
  const [limit, setLimit] = useState(pageSize);
  const visible = newest ? balls.slice(-limit).reverse() : balls.slice(0, limit);
  return (
    <section aria-labelledby="feed-title">
      <div className="mb-2 flex items-center justify-between sm:mb-3">
        <h2 id="feed-title" className="text-xl font-semibold tracking-tight sm:text-2xl">Ball by ball</h2>
        {balls.length > 0 && (
          <button className="flex min-h-11 items-center gap-1.5 text-sm text-slate-300 hover:text-white"
            onClick={() => { setNewest(!newest); setLimit(pageSize); }}>
            <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" fill="none"
              strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 13V2L2 5m9-2v11l3-3"/>
            </svg>
            {newest ? "Newest first" : "Oldest first"}
          </button>
        )}
      </div>
      <div className="panel">
        {balls.length === 0 ? <p className="p-8 text-center text-slate-300">Waiting for the first ball…</p> : (
          <ol className="divide-y divide-white/8">
            {visible.map((ball, i) => (
              <Delivery key={ball.seq} ball={ball} boundary={ball.innings !== (visible[i - 1]?.innings ?? innings)} />
            ))}
          </ol>
        )}
        {balls.length > limit && (
          <button onClick={() => setLimit(limit + pageSize)}
            className="w-full border-t border-white/10 p-4 text-sm font-medium text-indigo-300 hover:text-white">
            Show {newest ? "earlier" : "later"} balls
          </button>
        )}
      </div>
    </section>
  );
}

function Leaderboard({ leaderboard }: Pick<MatchState, "leaderboard">) {
  return (
    <section aria-labelledby="leaderboard-title">
      <h2 id="leaderboard-title" className="mb-3 text-xl font-semibold tracking-tight">Leaderboard</h2>
      <div className="panel text-sm">
        {leaderboard === "loading" ? (
          <p role="status" className="p-5 text-slate-300">Loading leaderboard…</p>
        ) : leaderboard === "error" ? (
          <p role="alert" className="p-5 text-rose-300">Couldn’t load the leaderboard.</p>
        ) : leaderboard.length === 0 ? (
          <p className="p-5 text-slate-300">No scored predictions yet.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full table-fixed text-left">
              <thead className="sticky top-0 bg-[#191c25] text-xs text-slate-400">
                <tr>
                  <th className="w-16 py-3 pl-4 font-medium">Rank</th>
                  <th className="font-medium">Fan</th>
                  <th className="w-20 pr-4 text-right font-medium">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {leaderboard.map(({ userId, name, points }, index) => (
                  <tr key={userId}>
                    <td className="py-3 pl-4 text-slate-400">{index + 1}</td>
                    <th scope="row" className="wrap-anywhere font-medium">{name}</th>
                    <td className="pr-4 text-right font-semibold text-indigo-200">{points}</td>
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

const chatTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

function LiveChat({ chat, signedIn }: Pick<MatchState, "chat"> & { signedIn: boolean }) {
  return (
    <section aria-labelledby="chat-title">
      <h2 id="chat-title" className="mb-3 text-xl font-semibold tracking-tight">Live chat</h2>
      <div className="panel text-sm">
        {signedIn ? <ChatComposer /> : (
          <p className="border-b border-white/10 px-4 py-3 font-medium text-indigo-200">Log in to send messages.</p>
        )}
        {chat.length === 0 ? (
          <p className="p-5 leading-relaxed text-slate-300">
            Only messages received while connected appear here. Chat history is not replayed.
          </p>
        ) : (
          <ol className="max-h-96 divide-y divide-white/8 overflow-y-auto" aria-label="Newest messages first">
            {chat.slice().reverse().map(({ id, name, text, createdAt }) => (
              <li key={id} className="px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <strong className="wrap-anywhere font-semibold text-indigo-200">{name}</strong>
                  <time dateTime={createdAt} className="shrink-0 text-xs text-slate-400">
                    {chatTime.format(new Date(createdAt))}
                  </time>
                </div>
                <p className="mt-1 wrap-anywhere whitespace-pre-wrap text-slate-100">{text}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

const panels = ["Ball by ball", "Leaderboard", "Live chat", "Ask"] as const;

function MatchPanels({ state, innings, signedIn }: { state: MatchState; innings: number; signedIn: boolean }) {
  const [active, setActive] = useState<typeof panels[number]>("Ball by ball");
  const visibility = (panel: typeof active) => active === panel ? "min-w-0" : "hidden min-w-0 md:block";
  return (
    <div className="mt-5 sm:mt-7">
      <div role="group" aria-label="Match panels" className="mb-4 grid grid-cols-[1fr_1.25fr_1fr_0.75fr] gap-1 rounded-xl bg-white/5 p-1 md:hidden">
        {panels.map(panel => (
          <button key={panel} aria-pressed={active === panel} onClick={() => setActive(panel)}
            className="min-h-11 rounded-lg text-xs font-semibold text-slate-300 aria-pressed:bg-indigo-600 aria-pressed:text-white sm:text-sm">
            {panel}
          </button>
        ))}
      </div>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,42%)]">
        <div className={visibility("Ball by ball")}>
          <BallFeed balls={state.balls} innings={innings} />
        </div>
        <div className="space-y-6">
          <div className={visibility("Leaderboard")}><Leaderboard leaderboard={state.leaderboard} /></div>
          <div className={visibility("Live chat")}><LiveChat chat={state.chat} signedIn={signedIn} /></div>
          <div className={visibility("Ask")}><AskMatch /></div>
        </div>
      </div>
    </div>
  );
}

export function MatchCentre({ state, retry }: { state: MatchState; retry: () => void }) {
  const [user, setUser] = useState<string | null>(() => sessionToken() ? "" : null);
  const { connection } = state;
  const current = currentInnings(state.balls, state.initialInnings);
  return (
    <>
      <Header connection={connection} />
      <main className="wrap pb-12">
        <Account user={user} setUser={setUser} />
        {connection === "loading" ? <p className="panel py-16 text-center">Loading match…</p>
          : connection === "error" ? (
            <section className="panel px-4 py-12 text-center" role="alert">
              <h1 className="text-xl font-semibold">Couldn’t load the demo match</h1>
              <button onClick={retry} className="mt-5 rounded-full bg-indigo-600 px-6 py-3 font-semibold hover:bg-indigo-500">
                Try again
              </button>
            </section>
          ) : (
            <>
              {(connection === "disconnected" || connection === "reconnecting") && (
                <p className="mb-4 rounded-xl bg-amber-300/10 p-3 text-center text-sm text-amber-200">
                  Live updates paused. Retrying automatically…
                </p>
              )}
              <ScoreCard {...current} />
              <PredictionPanel current={current} signedIn={user !== null} live={connection === "live"} />
              <MatchPanels state={state} innings={current.innings} signedIn={user !== null} />
            </>
          )}
      </main>
    </>
  );
}
