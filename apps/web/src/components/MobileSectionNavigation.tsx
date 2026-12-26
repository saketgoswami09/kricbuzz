export function MobileSectionNavigation({ openLive }: { openLive: () => void }) {
  return <nav className="mobile-section-navigation" aria-label="Explore Krikbuzz">
    <button type="button" onClick={openLive}>Live match</button>
    <a href="#sample-schedule-title">Fixtures</a>
    <a href="#cricket-about-title">Stories</a>
    <a href="#about-krikbuzz-title">About</a>
  </nav>;
}
