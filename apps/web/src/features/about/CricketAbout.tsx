import { useState } from "react";
import { CalendarDays, MessageCircle, Radio, Trophy, ArrowRight } from "lucide-react";
import { sampleStories, type SampleStory } from "./sampleStories";
import { CountryFlag } from "../scorecard/CountryFlag";
import { sampleFixtures } from "../scorecard/sampleFixtures";
import { StoryCard } from "./StoryCard";
import { StoryDialog } from "./StoryDialog";
import "./cricketAbout.css";

const fixtures = sampleFixtures.filter(fixture => fixture.kind === "upcoming");

export function CricketAbout({ signedIn, login, openChat, openPredictions }: {
  signedIn: boolean; login: () => void; openChat: () => void; openPredictions: () => void;
}) {
  const [story, setStory] = useState<SampleStory>();
  return <section className="cricket-about" aria-labelledby="cricket-about-title">
    <header className="cricket-about-heading">
      <div><p className="about-eyebrow">The clubhouse</p><h2 id="cricket-about-title">Beyond the boundary</h2></div>
      <p>Sample editorial · India vs Australia</p>
    </header>
    <p className="about-disclosure">Stories and fixtures below are illustrative. Follow the recorded live match above.</p>
    <div className="cricket-about-layout">
      <div className="about-main">
        <div className="story-mosaic">
          <StoryCard story={sampleStories[0]} variant="lead" open={setStory} />
          <div className="story-stack">
            {sampleStories.slice(1, 3).map(item => <StoryCard key={item.id} story={item} variant="compact" open={setStory} />)}
          </div>
        </div>
        <div className="about-lower">
          <section className="about-krikbuzz" aria-labelledby="about-krikbuzz-title">
            <p className="about-eyebrow">Made for match day</p>
            <h3 id="about-krikbuzz-title">About Krikbuzz Live</h3>
            <p>For the fans who watch every ball — and have something to say about every one.</p>
            <p>Krikbuzz Live brings the score, ball-by-ball commentary and the conversation into one match centre. Follow our continuous cricket demo, compare your next-over calls and enjoy the game together.</p>
            <dl className="about-features">
              <div><dt><Radio size={17} aria-hidden="true" />Stay with the action</dt><dd>Live scores and delivery-by-delivery commentary.</dd></div>
              <div><dt><MessageCircle size={17} aria-hidden="true" />Find your cricket crowd</dt><dd>Join the live chat while the match unfolds.</dd></div>
              <div><dt><Trophy size={17} aria-hidden="true" />Back your reading of the game</dt><dd>Predict next-over runs and follow the fan leaderboard.</dd></div>
            </dl>
          </section>
          <StoryCard story={sampleStories[3]} variant="feature" open={setStory} />
        </div>
      </div>
      <aside className="about-sidebar" aria-label="More cricket">
        <section className="sample-schedule" aria-labelledby="sample-schedule-title">
          <h3 id="sample-schedule-title"><CalendarDays size={16} aria-hidden="true" />Sample fixtures</h3>
          {fixtures.map(fixture => <div className="sample-schedule-row" key={fixture.format}>
            <p className="sample-format">{fixture.format}<span>Preview</span></p>
            <div className="sample-pair">
              <strong><CountryFlag team={fixture.teams[0]} />{fixture.teams[0]}</strong>
              <span>vs</span>
              <strong><CountryFlag team={fixture.teams[1]} />{fixture.teams[1]}</strong>
            </div>
            <p className="sample-venue">{fixture.venue} · {fixture.date} · {fixture.time}</p>
          </div>)}
          <p className="sample-schedule-note">Illustrative schedule, not live fixtures.</p>
        </section>
        <section className="about-join">
          <MessageCircle size={22} aria-hidden="true" />
          <h3>A seat in the stands.</h3>
          <p>{signedIn ? "Your cricket crowd is in the live chat." : "Join the conversation in the live demo match."}</p>
          <button className="quiet" onClick={signedIn ? openChat : login}>{signedIn ? "Open live chat" : "Log in to join"}<ArrowRight size={15} aria-hidden="true" /></button>
        </section>
        <section className="about-predictions">
          <Trophy size={26} aria-hidden="true" />
          <p className="about-eyebrow">The next over</p>
          <h3>Read the game.<br />Make your call.</h3>
          <p>Predict the next over in the live demo and see where you stand.</p>
          <button onClick={openPredictions}>Open live predictions<ArrowRight size={15} aria-hidden="true" /></button>
        </section>
      </aside>
    </div>
    <footer className="clubhouse-footer"><strong>Krikbuzz Live</strong><span>Cricket. In good company.</span></footer>
    {story && <StoryDialog story={story} close={() => setStory(undefined)} />}
  </section>;
}
