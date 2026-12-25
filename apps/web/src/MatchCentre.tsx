import { useLayoutEffect, useRef, useState } from "react";
import { Account } from "./Account";
import { AskMatch } from "./AskMatch";
import { ChatComposer } from "./ChatComposer";
import { sessionToken } from "./auth";
import { PredictionPanel } from "./PredictionPanel";
import type { MatchState } from "./followDemo";
import { matchId, computeScore, currentInnings, type Ball } from "./match";

const labels = {
  replaying: "Replaying", loading: "Loading", error: "Unavailable", connecting: "Connecting",
  live: "Live", disconnected: "Disconnected", reconnecting: "Reconnecting"
};

function Status({ connection }: Pick<MatchState, "connection">) {
  return <span role="status" className="status" data-state={connection}>
    <span className="size-1.5 rounded-full bg-current" />{labels[connection]}
  </span>;
}

const icons = {
  Matches: "M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2ZM7 3v4m10-4v4M3 10h18M7 14h3m4 0h3M7 17h3",
  Live: "M8 12a4 4 0 108 0 4 4 0 10-8 0M6 6a8.5 8.5 0 000 12M18 6a8.5 8.5 0 010 12M3.5 3.5a12 12 0 000 17m17-17a12 12 0 010 17",
  Predict: "M20 11v1a8 8 0 11-8-8h1M16 12a4 4 0 11-4-4m0 4 6-6m-1 1V4l3-2v3h3l-3 2Z",
  Chat: "M4 18a9 8 0 111.5 1.5L2 21ZM8 10h8m-8 4h5",
  Ask: "M22 12a10 10 0 11-20 0 10 10 0 1120 0M9 9a3 3 0 116 0c0 2-3 2-3 5m0 3h.01"
};
type View = keyof typeof icons;

function Navigation({ view, select }: { view: View; select: (next: View) => void }) {
  return (
    <nav aria-label="Match panels" className="fixed inset-x-0 bottom-0 z-10 flex border-t border-rule bg-white pb-[env(safe-area-inset-bottom)] md:static md:ml-8 md:border-none md:pb-0">
      {(Object.keys(icons) as View[]).map(key => (
        <button key={key} aria-pressed={view === key} onClick={() => select(key)}
          className={`flex h-16 flex-1 flex-col items-center justify-center gap-1 border-t-[3px] border-transparent text-xs font-semibold text-muted hover:bg-mint focus-visible:-outline-offset-4 aria-pressed:border-grass aria-pressed:text-pitch md:h-[68px] md:flex-none md:flex-row md:gap-2 md:border-t-0 md:border-b-[3px] md:px-4 md:text-sm ${key === "Matches" || key === "Live" ? "" : "md:hidden"}`}>
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={icons[key]} />
          </svg>
          {key}
        </button>
      ))}
    </nav>
  );
}

function Brand() {
  return <div className="flex shrink-0 items-center gap-1.5 text-lg font-extrabold tracking-tight sm:text-2xl">
    <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="22" cy="18" r="16" fill="#00994e"/>
      <path d="M7 23Q26 22 27 3M12 31Q31 28 35 9" stroke="white" strokeWidth="2" fill="none"/>
      <path d="M9 27Q29 26 31 6" stroke="white" strokeWidth="2" strokeDasharray="2 2" fill="none"/>
      <path d="M1 35 14 22l4 4-14 11zm10 3 9-9 2 2-7 7z" fill="#073a29"/>
    </svg>
    <span>Krikbuzz<span className="text-pitch"> Live</span></span>
  </div>;
}

function matchName(id: string) {
  return id === "demo" ? "Demo match" : id;
}

function MatchList({ state, current, open }: {
  state: MatchState; current: ReturnType<typeof currentInnings>; open: () => void
}) {
  const { innings, score } = current;
  return (
    <section aria-labelledby="matches-title" className="mx-auto max-w-2xl px-3 py-4">
      <h1 id="matches-title" className="mb-4">Matches</h1>
      <div className="space-y-3">
        {(state.matches?.length ? state.matches : [matchId]).map(id => id === matchId ? (
          <button key={id} className="w-full rounded-xl border border-rule bg-white p-5 text-left hover:border-grass" onClick={open}>
            <span className="flex items-center justify-between font-bold">{matchName(id)}<Status connection={state.connection} /></span>
            <span className="mt-3 flex items-baseline gap-2 border-t border-rule pt-3 text-sm text-muted">
              {current.battingTeam} · {inningsLabel(innings)}
              <strong className="ml-auto text-2xl text-ink">{score.runs}/{score.wickets}</strong>
              {score.overs} overs
            </span>
            <span className="mt-3 block text-sm font-semibold text-pitch">Open match centre →</span>
          </button>
        ) : (
          <a key={id} className="block rounded-xl border border-rule bg-white p-5 font-bold hover:border-grass"
            href={"?match=" + encodeURIComponent(id)}>{matchName(id)} <span className="float-right text-pitch">→</span></a>
        ))}
      </div>
    </section>
  );
}

const extraNames = { none: "", no_ball: "No ball", wide: "Wide", bye: "Bye", leg_bye: "Leg bye" };

function outcome(ball: Ball) {
  const result = deliveryOutcome(ball);
  return ball.freeHit ? { ...result, text: "Free hit · " + result.text } : result;
}

function deliveryOutcome(ball: Ball) {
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
  return { tone, mark: runs, text: runs === 4 ? "Four" : runs === 6 ? "Six" : runs ? total : "Dot ball" };
}

function inningsLabel(innings: number) {
  const suffix = innings % 100 >= 11 && innings % 100 <= 13
    ? "th"
    : ["th", "st", "nd", "rd"][innings % 10] ?? "th";
  return `${innings}${suffix} innings`;
}

function count(value: number, unit: string) {
  return `${value} ${unit}${value === 1 ? "" : "s"}`;
}

function MatchSummary({ current }: { current: ReturnType<typeof currentInnings> }) {
  const { result, target, runsNeeded, ballsRemaining, requiredRunRate, inningsScores } = current;
  return (
    <div className="border-t border-rule px-4 py-3 text-sm md:px-6" aria-live="polite">
      <div className="grid grid-cols-2 gap-3">
        {inningsScores.map(({ innings, battingTeam, score }) => (
          <div key={innings}>
            <p className="font-semibold">{battingTeam}</p>
            <p className="text-muted">
              <strong className="text-ink">{score.runs}/{score.wickets}</strong> · {score.overs} overs
            </p>
          </div>
        ))}
      </div>
      {result ? (
        <p className="mt-2 font-bold text-pitch">
          {result.type === "tie" ? "Match tied" : `${result.winner} won by ${
            "runs" in result ? count(result.runs, "run") : count(result.wickets, "wicket")
          }`}
        </p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-muted">
          <span>{current.battingTeam} batting · {current.bowlingTeam} bowling</span>
          {target !== null && <strong className="text-ink">Target {target}</strong>}
          <span>
            {runsNeeded !== null && `${count(runsNeeded, "run")} needed from `}
            {count(ballsRemaining, "ball")}{runsNeeded === null && " remaining"}
          </span>
          {requiredRunRate !== null && <span>Required rate {requiredRunRate.toFixed(2)}</span>}
        </div>
      )}
    </div>
  );
}

function ScoreCard({ state, current }: { state: MatchState; current: ReturnType<typeof currentInnings> }) {
  const { innings, score } = current;
  const recent = state.balls.slice(-8);
  const last = recent.at(-1);
  const result = last && outcome(last);
  return (
    <section className="panel overflow-hidden" aria-labelledby="match-title">
      <div className="flex items-center justify-between px-4 pt-4 md:px-6 md:pt-5">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 id="match-title">{matchName(matchId)}</h1>
          <span className="text-sm font-medium text-muted">{inningsLabel(innings)}</span>
        </div>
        <Status connection={state.connection} />
      </div>
      <div className="grid items-center gap-4 px-4 py-4 md:grid-cols-[1fr_44%] lg:grid-cols-[1fr_42%] md:px-6 md:py-5">
        <div aria-live="polite" aria-atomic="true" className="flex items-center justify-between gap-2 md:justify-start md:gap-4 lg:gap-10">
          <strong className="text-[clamp(2.5rem,11vw,3.75rem)] leading-none tracking-tighter">{score.runs}/{score.wickets}</strong>
          <div className="border-l border-rule pl-4 md:pl-4 lg:pl-8">
            <p className="text-xl font-bold md:text-2xl">{score.overs}</p>
            <p className="text-xs font-medium text-muted">Overs</p>
          </div>
          <div>
            <p className="text-xl font-bold md:text-2xl">{current.currentRunRate.toFixed(2)}</p>
            <p className="text-xs font-medium text-muted">Run rate</p>
          </div>
        </div>
        <div className="over-strip border-rule max-md:border-t max-md:pt-3 md:border-l md:pl-4 lg:pl-8">
          <h2 className="mb-2 text-sm">Last 8 balls</h2>
          <ol className="grid grid-cols-8 justify-items-center gap-1">
            {recent.map(ball => {
              const { tone, mark, text } = outcome(ball);
              return <li key={ball.seq} className="badge" data-tone={tone} aria-label={inningsLabel(ball.innings) + ", " + text}>{mark}</li>;
            })}
            {Array.from({ length: 8 - recent.length }, (_, i) =>
              <li className="badge text-muted" aria-hidden="true" key={"empty" + i}>–</li>
            )}
          </ol>
        </div>
      </div>
      <MatchSummary current={current} />
      <div aria-label="Latest ball" className="flex min-h-14 flex-wrap items-center gap-x-2 md:gap-x-3 bg-mint px-4 py-2 text-sm md:px-6">
        <span className="text-xs font-bold tracking-wide text-pitch uppercase">Last ball</span>
        {last && result ? <>
          <strong>{last.innings !== innings && inningsLabel(last.innings) + " · "}{last.over}.{last.ballInOver}</strong>
          <strong data-tone={result.tone}>{result.text}</strong>
          <span className="text-muted max-md:w-full">{last.bowler} to {last.batter}</span>
        </> : <span>Waiting for the first ball…</span>}
      </div>
    </section>
  );
}

type FeedState = Pick<MatchState, "balls" | "commentary">;
type Over = { innings: number; over: number; deliveries: Ball[] };

function groupOvers({ balls, commentary }: FeedState, limit: number, newest: boolean) {
  const groups: Over[] = [];
  let latest: Ball | undefined;
  // Walk from the live end so pagination never splits an over, even with extras.
  for (let i = balls.length - 1; i >= 0; i--) {
    const ball = balls[i];
    let group = groups.at(-1);
    if (!group || group.innings !== ball.innings || group.over !== ball.over) {
      if (groups.length === limit) break;
      group = { innings: ball.innings, over: ball.over, deliveries: [] };
      groups.push(group);
    }
    group.deliveries.push(ball);
    if (!latest && commentary?.has(ball.seq)) latest = ball;
  }
  const hasEarlier = groups.at(-1)?.deliveries.at(-1) !== balls[0];
  if (!newest) {
    groups.reverse();
    groups.forEach(group => group.deliveries.reverse());
  }
  return { groups, hasEarlier, latest };
}

function Delivery({ ball, line, featured }: { ball: Ball; line?: string; featured: boolean }) {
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

function CommentaryOver({ group, active, commentary, latest, previousSeq, newest }: {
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
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className={open ? "rotate-180" : ""}>
              <path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.75" />
            </svg>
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

const pageSize = 6;

function BallFeed({ connection, ...live }: FeedState & Pick<MatchState, "connection">) {
  const [newest, setNewest] = useState(true);
  const [limit, setLimit] = useState(pageSize);
  const viewport = useRef<HTMLDivElement>(null);
  // followDemo replaces arrays and maps. Hold both while reading so even late
  // lines and automatic over collapses cannot move the reader's position.
  const [paused, setPaused] = useState<FeedState>();
  const { balls, commentary } = paused ?? live;
  const previousSeq = useRef(balls.at(-1)?.seq ?? 0);
  const unseen = paused && (balls.length !== live.balls.length || commentary !== live.commentary);
  const { groups, hasEarlier, latest } = groupOvers(paused ?? live, limit, newest);
  const last = balls.at(-1);
  const active = newest ? groups[0] : groups.at(-1);

  useLayoutEffect(() => {
    const element = viewport.current;
    if (!paused && element) element.scrollTop = newest ? 0 : element.scrollHeight;
  }, [balls, commentary, newest, paused]);

  useLayoutEffect(() => {
    previousSeq.current = Math.max(previousSeq.current, balls.at(-1)?.seq ?? 0);
  }, [balls]);

  const earlier = hasEarlier && (
    <button className="quiet w-full" onClick={() => setLimit(limit + pageSize)}>Show earlier overs</button>
  );
  return (
    <section aria-labelledby="feed-title" className="panel commentary-panel">
      <div className="heading commentary-heading">
        <h2 id="feed-title">Live commentary</h2>
        <span className="commentary-connection">{connection === "live" ? "Real-time" : labels[connection]}</span>
        {last && <button className="min-h-11 text-sm font-semibold text-muted hover:text-pitch"
          onClick={() => { setPaused(undefined); setNewest(!newest); }}>
          <span aria-hidden="true">{newest ? "↓" : "↑"} </span>{newest ? "Newest first" : "Oldest first"}
        </button>}
      </div>
      <div className="relative">
        <div role="region" aria-label="Commentary overs" tabIndex={0} className="commentary-overs"
          ref={viewport} onScroll={({ currentTarget: element }) => {
            const distance = newest ? element.scrollTop : element.scrollHeight - element.clientHeight - element.scrollTop;
            if (distance > 48) setPaused(previous => previous ?? live);
            else setPaused(undefined);
          }}>
          {!last && <p className="p-8 text-center text-muted">Waiting for the first ball…</p>}
          {!newest && earlier}
          {groups.map((group, i) => (
            <div key={group.innings + "-" + group.over}>
              {group.innings !== groups[i - 1]?.innings && (
                <h3 className="bg-canvas px-4 py-2 text-xs font-bold tracking-wide text-muted uppercase">
                  {inningsLabel(group.innings)}
                </h3>
              )}
              <CommentaryOver group={group} active={group === active} commentary={commentary} latest={latest}
                previousSeq={previousSeq.current} newest={newest} />
            </div>
          ))}
          {newest && earlier}
        </div>
        <div aria-live="polite" className={`absolute inset-x-0 flex justify-center pointer-events-none ${newest ? "top-2" : "bottom-2"}`}>
          {unseen && <button className="action pointer-events-auto shadow-md" onClick={() => {
            setPaused(undefined);
            viewport.current?.focus({ preventScroll: true });
          }}>New commentary</button>}
        </div>
      </div>
    </section>
  );
}

function Leaderboard({ leaderboard }: Pick<MatchState, "leaderboard">) {
  return (
    <section className="panel" aria-labelledby="leaderboard-title">
      <h2 id="leaderboard-title" className="heading">Leaderboard</h2>
      <div className="text-sm">
        {leaderboard === "loading" ? (
          <p role="status" className="p-5 text-muted">Loading leaderboard…</p>
        ) : leaderboard === "error" ? (
          <p role="alert" className="p-5 text-danger">Couldn’t load the leaderboard.</p>
        ) : leaderboard.length === 0 ? (
          <p className="p-5 text-muted">No scored predictions yet.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full table-fixed text-left">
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

const chatTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

function LiveChat({ chat, signedIn, login }: Pick<MatchState, "chat"> & { signedIn: boolean; login: () => void }) {
  return (
    <section className="panel" aria-labelledby="chat-title">
      <h2 id="chat-title" className="heading">Live chat</h2>
      <div className="text-sm">
        {signedIn ? <ChatComposer /> : (
          <button className="quiet w-full justify-start border-b border-rule" onClick={login}>Log in to send messages</button>
        )}
        {chat.length === 0 ? (
          <p className="px-4 py-3 leading-relaxed text-muted">
            New messages appear while you are connected. Earlier messages aren’t shown.
          </p>
        ) : (
          <ol className="max-h-96 divide-y divide-rule overflow-y-auto" aria-label="Newest messages first">
            {chat.slice().reverse().map(({ id, name, text, createdAt }) => (
              <li key={id} className="px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <strong className="wrap-anywhere font-semibold text-pitch">{name}</strong>
                  <time dateTime={createdAt} className="shrink-0 text-xs text-muted">
                    {chatTime.format(new Date(createdAt))}
                  </time>
                </div>
                <p className="mt-1 wrap-anywhere whitespace-pre-wrap text-ink">{text}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

export function MatchCentre({ state, retry }: { state: MatchState; retry: () => void }) {
  const [user, setUser] = useState<string | null>(() => sessionToken() ? "" : null);
  const loginRef = useRef<HTMLButtonElement>(null);
  const login = () => loginRef.current?.click();
  const [view, setView] = useState<View>("Live");
  const { connection } = state;
  const current = currentInnings(state.balls, state.initialInnings, state.match);
  const visibility = (panel: View) => view === panel ? "min-w-0" : "hidden min-w-0 md:block";
  function select(next: View) {
    setView(next);
    document.documentElement.scrollTop = 0;
  }

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-rule bg-white">
        <div className="wrap flex min-h-14 items-center gap-1">
          <Brand />
          <Navigation view={view} select={select} />
          <div className="ml-auto min-w-0"><Account loginRef={loginRef} user={user} setUser={setUser} /></div>
        </div>
      </header>
      <main className="wrap md:py-6">
        {connection === "loading" ? <p className="panel py-16 text-center">Loading match…</p>
          : connection === "error" ? (
            <section className="panel px-4 py-12 text-center" role="alert">
              <h1>Couldn’t load the match</h1>
              <button onClick={retry} className="action mt-5">Try again</button>
              {matchId !== "demo" && <a className="quiet" href="/">Demo match</a>}
            </section>
          ) : (
            <>
              {view === "Matches" && <MatchList state={state} current={current} open={() => select("Live")} />}
              <div hidden={view === "Matches"}>
                <ScoreCard current={current} state={state} />
                {connection !== "live" && (
                  <p className="bg-amber-50 p-2 text-center text-sm text-warning">
                    {connection === "replaying" ? "Catching up on missed balls…" :
                      connection === "connecting" ? "Connecting to the live feed…" : "Live updates paused. Retrying automatically…"}
                  </p>
                )}
                <div className="mt-2 grid items-start gap-2 md:mt-5 md:grid-cols-[minmax(0,1fr)_minmax(320px,36%)] md:gap-5">
                  <div className={visibility("Live")}>
                    <BallFeed balls={state.balls} commentary={state.commentary} connection={connection} />
                  </div>
                  <div className="space-y-2 md:space-y-4">
                    <div className={visibility("Predict") + " space-y-2 md:space-y-4"}>
                      <PredictionPanel login={login} current={current} signedIn={user !== null} live={connection === "live"} />
                      <Leaderboard leaderboard={state.leaderboard} />
                    </div>
                    <div className={visibility("Chat")}><LiveChat login={login} chat={state.chat} signedIn={user !== null} /></div>
                    <div className={visibility("Ask")}><AskMatch /></div>
                  </div>
                </div>
              </div>
            </>
          )}
      </main>
    </>
  );
}
