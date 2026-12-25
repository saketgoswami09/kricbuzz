import { useMemo, useRef, useState } from "react";
import { Account } from "../features/account/Account";
import { AskMatch } from "../features/ask/AskMatch";
import { sessionToken } from "../features/account/auth";
import { PredictionPanel } from "../features/predictions/PredictionPanel";
import { Brand } from "../components/Brand";
import { Navigation, type View } from "../components/Navigation";
import { BallFeed } from "../features/commentary/BallFeed";
import { LiveChat } from "../features/chat/LiveChat";
import { MatchList } from "../features/matches/MatchList";
import { Leaderboard } from "../features/predictions/Leaderboard";
import { MatchCarousel } from "../features/scorecard/MatchCarousel";
import { BattingCard } from "../features/scorecard/BattingCard";
import { MatchContext } from "../features/scorecard/MatchContext";
import { CricketAbout } from "../features/about/CricketAbout";
import { MatchTabs, type MatchTab } from "./MatchTabs";
import type { MatchState } from "../match/followDemo";
import { matchId, currentInnings } from "../match/match";

const panelViews = {
  "Live commentary": "Live",
  "Live chat": "Chat",
  Leaderboard: "Ranks",
  Scorecard: "Scorecard"
} as const satisfies Record<MatchTab, View>;

export function MatchCentre({ state, retry }: { state: MatchState; retry: () => void }) {
  const [user, setUser] = useState<string | null>(() => sessionToken() ? "" : null);
  const loginRef = useRef<HTMLButtonElement>(null);
  const login = () => loginRef.current?.click();
  const [view, setView] = useState<View>("Live");
  const { connection } = state;
  const current = useMemo(
    () => currentInnings(state.balls, state.initialInnings, state.match),
    [state.balls, state.initialInnings, state.match]
  );
  const tab = (Object.keys(panelViews) as MatchTab[]).find(name => panelViews[name] === view) ?? "Live commentary";
  function select(next: View) {
    setView(next);
    if (next === "Matches" || next === "Live") {
      document.documentElement.scrollTop = 0;
      return;
    }
    requestAnimationFrame(() => {
      document.querySelector('[role="tabpanel"]:not([hidden])')?.scrollIntoView?.({ block: "start" });
    });
  }

  return (
    <>
      <a href="#match-main" className="skip-link">Skip to match</a>
      <header className="site-header sticky top-0 z-10">
        <div className="wrap flex min-h-14 items-center gap-1">
          <Brand />
          <Navigation view={view} select={select} />
          <div className="ml-auto min-w-0"><Account loginRef={loginRef} user={user} setUser={setUser} /></div>
        </div>
      </header>
      <main id="match-main" tabIndex={-1} className="wrap md:py-6">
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
                {connection !== "live" && (
                  <p className="bg-amber-50 p-2 text-center text-sm text-warning">
                    {connection === "replaying" ? "Catching up on missed balls…" :
                      connection === "connecting" ? "Connecting to the live feed…" : "Live updates paused. Retrying automatically…"}
                  </p>
                )}
                <div className="grid min-w-0 gap-4 md:gap-5">
                  <MatchCarousel current={current} state={state} />
                  <MatchTabs active={tab} select={name => setView(panelViews[name])} panels={{
                    "Live commentary": <div className="commentary-layout">
                      <BallFeed visible={view !== "Matches" && tab === "Live commentary"}
                        balls={state.balls} commentary={state.commentary} connection={connection} />
                      <MatchContext current={current} balls={state.balls} />
                    </div>,
                    "Live chat": <LiveChat login={login} chat={state.chat} signedIn={user !== null} />,
                    Leaderboard: (
                      <div className="panel divide-y divide-rule">
                        <Leaderboard leaderboard={state.leaderboard} />
                        <PredictionPanel login={login} current={current} signedIn={user !== null} live={connection === "live"} />
                      </div>
                    ),
                    Scorecard: tab === "Scorecard" && <div className="panel"><BattingCard current={current} balls={state.balls} /></div>
                  }} />
                  <AskMatch />
                  <CricketAbout signedIn={user !== null} login={login}
                    openChat={() => select("Chat")} openPredictions={() => select("Ranks")} />
                </div>
              </div>
            </>
          )}
      </main>
    </>
  );
}
