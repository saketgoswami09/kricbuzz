import { ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { Fragment, useRef, useState, type ComponentProps } from "react";
import placeholder from "../../assets/player-placeholder.svg";
import { imageFor } from "../../assets/images";
import { ScoreCard } from "./ScoreCard";
import { sampleFixtures, type SampleFixture } from "./sampleFixtures";
import "./matchCards.css";

function Flag({ team }: { team: SampleFixture["teams"][number] }) {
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

function SampleCard({ fixture }: { fixture: SampleFixture }) {
  const { teams, title, venue } = fixture;
  const upcoming = fixture.kind === "upcoming";
  return <>
    <h2>{title}</h2>
    <div className="fixture-meta">
      <MapPin size={14} aria-hidden="true" />{venue}
      <span className="sample-label">{upcoming ? "Sample fixture" : "Sample result"}</span>
    </div>
    {upcoming ? <>
      <div className="fixture-teams scheduled">
        <Flag team={teams[0]} /><span>{teams[0]}</span>
        <Flag team={teams[1]} /><span>{teams[1]}</span>
        <p>{fixture.date}<br />{fixture.time}</p>
      </div>
      <p className="fixture-summary">Upcoming</p>
    </> : <>
      <div className="fixture-teams">
        {teams.map((team, i) => <Fragment key={team}>
          <Flag team={team} /><span>{team}</span>
          <strong>{fixture.scores[i]}</strong><span>({fixture.overs[i]})</span>
        </Fragment>)}
      </div>
      <p className="fixture-summary">{fixture.winner} won the match</p>
      <div className="fixture-award">
        <img src={imageFor(fixture.player.toLowerCase().replaceAll(" ", "-")) ?? placeholder}
          className="size-10 shrink-0 rounded-full object-cover" loading="lazy" alt="" width="40" height="40" />
        <p><strong>{fixture.player}</strong><br />Player of the Match</p>
        <p className="ml-auto text-right"><strong>{fixture.figures}</strong><br />{fixture.balls}</p>
      </div>
    </>}
  </>;
}

export function MatchCarousel(props: ComponentProps<typeof ScoreCard>) {
  return <section className="match-carousel" aria-label="Match cards">
    <ScoreCard {...props} />
  </section>;
}

export function SampleFixtureBrowser() {
  return <details className="sample-fixtures">
    <summary>Sample fixtures &amp; results <span>Illustrative only</span></summary>
    <FixtureCarousel />
  </details>;
}

function FixtureCarousel() {
  const [first, setFirst] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const total = sampleFixtures.length;
  const move = (delta: number) => setFirst(i => (i + delta + total) % total);

  return <section className="sample-carousel" aria-label="Sample matches" aria-roledescription="carousel"
    onKeyDown={event => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      move(event.key === "ArrowRight" ? 1 : -1);
    }}>
    <button className="fixture-arrow" aria-label="Previous match" onClick={() => move(-1)}>
      <ChevronLeft strokeWidth={3} />
    </button>
    <div className="fixture-track"
      onTouchStart={({ touches }) => {
        start.current = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : null;
      }}
      onTouchCancel={() => { start.current = null; }}
      onTouchEnd={({ changedTouches }) => {
        if (!start.current) return;
        const dx = changedTouches[0].clientX - start.current.x;
        const dy = changedTouches[0].clientY - start.current.y;
        if (Math.abs(dx) > Math.max(40, Math.abs(dy))) move(dx < 0 ? 1 : -1);
        start.current = null;
      }}>
      {/* Keep one neighbour on each side for continuous movement across the ends. */}
      {[-1, 0, 1, 2].map(offset => {
        const index = (first + offset + total) % total;
        return <article key={index} className="fixture-card" data-offset={offset}
          aria-hidden={offset < 0 || offset > 1 || undefined}>
          <SampleCard fixture={sampleFixtures[index]} />
        </article>;
      })}
    </div>
    <button className="fixture-arrow" aria-label="Next match" onClick={() => move(1)}>
      <ChevronRight strokeWidth={3} />
    </button>
    <span className="sr-only" aria-live="polite" aria-atomic="true">
      {first + 1} of {total} · {sampleFixtures[first].title}
    </span>
  </section>;
}
