import { ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { useRef, useState, type ComponentProps } from "react";
import placeholder from "../../assets/player-placeholder.svg";
import { ScoreCard, SplitBar } from "./ScoreCard";
import "./matchCards.css";

function Flag({ team }: { team: "IND" | "AUS" | "SL" | "ENG" }) {
  return <svg viewBox="0 0 30 20" width="26" height="17" className="rounded-[2px]" aria-hidden="true">
    {team === "IND" && <>
      <path fill="#ff9700" d="M0 0h30v7H0z" />
      <path fill="#078425" d="M0 13h30v7H0z" />
      <circle cx="15" cy="10" r="2.5" stroke="#194291" fill="none" />
      <path stroke="#194291" d="M13 10h4m-2-2v4" />
    </>}
    {team === "AUS" && <>
      <path fill="#002677" d="M0 0h30v20H0z" />
      <path stroke="white" strokeWidth="2" d="m0 0 15 10M0 10 15 0" />
      <path stroke="white" strokeWidth="3" d="M0 5h15M7.5 0v10" />
      <path stroke="#df1741" strokeWidth="1.6" d="M0 5h15M7.5 0v10" />
      <path fill="white" d="m7 11 1 3 3 1-3 1-1 3-1-3-3-1 3-1zM22 2h2v2h-2zM17 8h2v2h-2zM26 6h2v2h-2zM22 15h2v2h-2zM24 11h1v1h-1z" />
    </>}
    {team === "SL" && <>
      <path fill="#ffbe29" d="M0 0h30v20H0z" />
      <path fill="#006849" d="M2 2h4v16H2z" />
      <path fill="#eb6a1c" d="M6 2h4v16H6z" />
      <path fill="#861537" d="M12 2h16v16H12z" />
      <path fill="#ffbe29" d="M14 5h1v5h2V7l-1-1 4-1 1 3 4 1-1-4 2 1v6l1 3h-3l-1-3h-3l-1 3h-3l2-4h-4z" />
    </>}
    {team === "ENG" && <>
      <rect width="30" height="20" fill="white" stroke="#aaa" />
      <path stroke="#d9142c" strokeWidth="3.5" d="M15 0v20M0 10h30" />
    </>}
  </svg>;
}

function SampleCard({ upcoming }: { upcoming: boolean }) {
  return <article className="fixture-card">
    <h2>{upcoming ? "1st T20 · India’s tour of Australia" : "1st ODI · Sri Lanka’s tour of England"}</h2>
    <div className="fixture-meta">
      <MapPin size={14} aria-hidden="true" />{upcoming ? "Bangalore" : "Kennington Oval"}
      <span className="sample-label">{upcoming ? "Sample fixture" : "Sample result"}</span>
    </div>
    {upcoming ? <>
      <div className="fixture-teams scheduled">
        <Flag team="IND" /><span>IND</span>
        <Flag team="AUS" /><span>AUS</span>
        <p>27th February<br />9:30 AM IST</p>
      </div>
      <p className="fixture-summary">6 hrs 59 min for toss</p>
      <SplitBar labels={["IND", "DRAW", "AUS"]} values={[60, 10, 30]} description="Sample forecast" />
    </> : <>
      <div className="fixture-teams">
        <Flag team="SL" /><span>SL</span><strong>250/8</strong><span>(50)</span>
        <Flag team="ENG" /><span>ENG</span><strong>254/5</strong><span>(48.1)</span>
      </div>
      <p className="fixture-summary">England won the match</p>
      <div className="fixture-award">
        <img src={placeholder} alt="" width="40" height="40" />
        <p><strong>Ben Stokes</strong><br />Man of the Match</p>
        <p className="ml-auto text-right"><strong>5/37</strong><br />(7.3)</p>
      </div>
    </>}
  </article>;
}

export function MatchCarousel(props: ComponentProps<typeof ScoreCard>) {
  const [selected, setSelected] = useState(1);
  const start = useRef<{ x: number; y: number } | null>(null);
  const cards = [
    <SampleCard key="upcoming" upcoming />,
    <ScoreCard key="current" {...props} />,
    <SampleCard key="result" upcoming={false} />
  ];
  const move = (delta: number) => setSelected(i => (i + delta + cards.length) % cards.length);

  return <section className="match-carousel" aria-label="Match cards" aria-roledescription="carousel"
    onKeyDown={event => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      move(event.key === "ArrowRight" ? 1 : -1);
    }}
    onTouchStart={({ touches }) => {
      start.current = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : null;
    }}
    onTouchEnd={({ changedTouches }) => {
      if (!start.current) return;
      const dx = changedTouches[0].clientX - start.current.x;
      const dy = changedTouches[0].clientY - start.current.y;
      if (Math.abs(dx) > Math.max(45, Math.abs(dy))) move(dx < 0 ? 1 : -1);
      start.current = null;
    }}>
    <button className="fixture-arrow" aria-label="Previous match" onClick={() => move(-1)}>
      <ChevronLeft strokeWidth={3.5} />
    </button>
    <div className="fixture-track">
      {[-1, 0, 1].map(offset => {
        const card = cards[(selected + offset + cards.length) % cards.length];
        return <div key={card.key} className="fixture-slide" aria-current={offset === 0 || undefined}>
          {card}
        </div>;
      })}
    </div>
    <button className="fixture-arrow" aria-label="Next match" onClick={() => move(1)}>
      <ChevronRight strokeWidth={3.5} />
    </button>
    <span className="sr-only" aria-live="polite">Match {selected + 1} of {cards.length}</span>
  </section>;
}
