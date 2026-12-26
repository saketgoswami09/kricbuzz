import { useMemo, useRef, useState } from "react";
import { Account } from "../features/account/Account";
import { AskMatch } from "../features/ask/AskMatch";
import { sessionToken } from "../features/account/auth";
import { PredictionPanel } from "../features/predictions/PredictionPanel";
import { Brand } from "../components/Brand";
import { Navigation, type View } from "../components/Navigation";
import { MobileSectionNavigation } from "../components/MobileSectionNavigation";
import { BallFeed } from "../features/commentary/BallFeed";
import { LiveChat } from "../features/chat/LiveChat";
import { Leaderboard } from "../features/predictions/Leaderboard";
import { MatchCarousel, SampleFixtureBrowser } from "../features/scorecard/MatchCarousel";
import { BattingCard } from "../features/scorecard/BattingCard";
import { BattingLeaderboard } from "../features/scorecard/BattingLeaderboard";
import { MatchContext } from "../features/scorecard/MatchContext";
import { CricketAbout } from "../features/about/CricketAbout";
import { MatchTabs, type MatchTab } from "./MatchTabs";
import type { MatchState } from "../match/followDemo";
import { matchId, currentInnings } from "../match/match";
import "./mobile.css";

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
    if (next === "Live") {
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
          <div className="header-ask ml-auto"><AskMatch disabled={connection === "loading" || connection === "error"} /></div>
          <div className="header-account min-w-0"><Account loginRef={loginRef} user={user} setUser={setUser} /></div>
        </div>
      </header>
      <MobileSectionNavigation openLive={() => select("Live")} />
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
                    <BallFeed visible={tab === "Live commentary"}
                      balls={state.balls} commentary={state.commentary} connection={connection} />
                    <MatchContext current={current} balls={state.balls} />
                  </div>,
                  "Live chat": <LiveChat login={login} chat={state.chat} signedIn={user !== null} />,
                  Leaderboard: (
                    <div className="panel leaderboard-panel divide-y divide-rule">
                      <BattingLeaderboard current={current} balls={state.balls} />
                      <Leaderboard leaderboard={state.leaderboard} />
                      <PredictionPanel login={login} current={current} signedIn={user !== null} live={connection === "live"} />
                    </div>
                  ),
                  Scorecard: tab === "Scorecard" && <div className="panel"><BattingCard current={current} balls={state.balls} /></div>
                }} />
                <SampleFixtureBrowser />
                <CricketAbout signedIn={user !== null} login={login}
                  openChat={() => select("Chat")} openPredictions={() => select("Ranks")} />
              </div>
            </>
          )}
      </main>
    </>
  );
}
