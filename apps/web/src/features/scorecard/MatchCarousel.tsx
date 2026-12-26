import { ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { Fragment, useRef, useState, type ComponentProps } from "react";
import placeholder from "../../assets/player-placeholder.svg";
import { imageFor } from "../../assets/images";
import { CountryFlag, teamCode } from "./CountryFlag";
import { ScoreCard } from "./ScoreCard";
import { sampleFixtures, type SampleFixture } from "./sampleFixtures";
import "./matchCards.css";

function SampleCard({ fixture }: { fixture: SampleFixture }) {
  const { teams, format, venue } = fixture;
  const upcoming = fixture.kind === "upcoming";
  return <>
    <h2>{format} · {teams.join(" vs ")}</h2>
    <div className="fixture-meta">
      <MapPin size={14} aria-hidden="true" />{venue}
      <span className="sample-label">{upcoming ? "Sample fixture" : "Sample result"}</span>
    </div>
    {upcoming ? <>
      <div className="fixture-teams scheduled">
        <CountryFlag team={teams[0]} /><span>{teamCode(teams[0])}</span>
        <CountryFlag team={teams[1]} /><span>{teamCode(teams[1])}</span>
        <p>{fixture.date}<br />{fixture.time}</p>
      </div>
      <p className="fixture-summary">Upcoming</p>
    </> : <>
      <div className="fixture-teams">
        {teams.map((team, i) => <Fragment key={team}>
          <CountryFlag team={team} /><span>{teamCode(team)}</span>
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
      {first + 1} of {total} · {sampleFixtures[first].teams.join(" vs ")}
    </span>
  </section>;
}
