import "./commentary.css";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Pause, Play, Zap } from "lucide-react";
import { labels } from "../../components/Status";
import type { MatchState } from "../../match/followDemo";
import { inningsLabel } from "../../match/presentation";
import { CommentaryOver } from "./CommentaryOver";
import { groupOvers, type FeedState } from "./groupOvers";

const pageSize = 6;

export function BallFeed({ visible, connection, ...live }: FeedState & Pick<MatchState, "connection"> & { visible: boolean }) {
  const [newest, setNewest] = useState(true);
  const [highlights, setHighlights] = useState(false);
  const [manualPause, setManualPause] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const viewport = useRef<HTMLDivElement>(null);
  // followDemo replaces arrays and maps. Hold both while reading so even late
  // lines and automatic over collapses cannot move the reader's position.
  const [paused, setPaused] = useState<FeedState>();
  const { balls, commentary } = paused ?? live;
  const previousSeq = useRef(balls.at(-1)?.seq ?? 0);
  const unseen = paused && (balls.length !== live.balls.length || commentary !== live.commentary);
  const { groups, hasEarlier, latest } = useMemo(
    () => groupOvers({ balls, commentary }, limit, newest, highlights),
    [balls, commentary, limit, newest, highlights]
  );
  const last = balls.at(-1);
  const active = newest ? groups[0] : groups.at(-1);

  useLayoutEffect(() => {
    const element = viewport.current;
    if (visible && !paused && element) element.scrollTop = newest ? 0 : element.scrollHeight;
  }, [visible, balls, commentary, newest, paused, highlights]);

  useLayoutEffect(() => {
    previousSeq.current = Math.max(previousSeq.current, balls.at(-1)?.seq ?? 0);
  }, [balls]);

  function resume() {
    setManualPause(false);
    setPaused(undefined);
  }

  const earlier = hasEarlier && (
    <button className="quiet w-full" onClick={() => setLimit(limit + pageSize)}>Show earlier overs</button>
  );
  return (
    <section aria-labelledby="feed-title" className="panel commentary-panel">
      <div className="commentary-heading">
        <h2 id="feed-title">Ball-by-ball commentary</h2>
        <span className="commentary-connection" data-live={connection === "live" && !paused} role="status">
          {connection !== "live" ? labels[connection] : paused ? "Paused" : "Live"}
        </span>
        {last && <div className="commentary-tools">
          <button onClick={() => { resume(); setNewest(!newest); }}>
            {newest ? <ArrowDown size={15} /> : <ArrowUp size={15} />}
            {newest ? "Newest first" : "Oldest first"}
          </button>
          <button aria-label="Highlights" aria-pressed={highlights} title="Show boundaries and wickets"
            onClick={() => { resume(); setHighlights(!highlights); }}>
            <Zap size={15} />Highlights
          </button>
          <button aria-label={paused ? "Resume commentary" : "Pause commentary"} onClick={() => {
            if (paused) resume();
            else { setManualPause(true); setPaused(live); }
          }}>
            {paused ? <Play size={15} /> : <Pause size={15} />}
            {paused ? "Resume" : "Pause"}
          </button>
        </div>}
      </div>
      <div className="relative">
        <div role="region" aria-label="Commentary overs" tabIndex={0} className="commentary-overs"
          ref={viewport} onScroll={({ currentTarget: element }) => {
            if (manualPause) return;
            const distance = newest ? element.scrollTop : element.scrollHeight - element.clientHeight - element.scrollTop;
            if (distance > 48) setPaused(previous => previous ?? live);
            else setPaused(undefined);
          }}>
          {!last && <p className="p-8 text-center text-muted">Waiting for the first ball…</p>}
          {last && highlights && !groups.length && <p className="p-8 text-center text-sm text-muted">
            No boundaries or wickets in these overs.
          </p>}
          {!newest && earlier}
          {groups.map((group, i) => (
            <div key={group.innings + "-" + group.over}>
              {group.innings !== groups[i - 1]?.innings && (
                <h3 className="innings-heading">
                  {inningsLabel(group.innings)}
                </h3>
              )}
              <CommentaryOver group={group} active={group === active} commentary={commentary} latest={latest}
                previousSeq={previousSeq.current} highlights={highlights} />
            </div>
          ))}
          {newest && earlier}
        </div>
        <div aria-live="polite" className={`absolute inset-x-0 flex justify-center pointer-events-none ${newest ? "top-2" : "bottom-2"}`}>
          {unseen && <button className="action pointer-events-auto shadow-md" onClick={() => {
            resume();
            viewport.current?.focus({ preventScroll: true });
          }}>{newest ? <ArrowUp size={15} /> : <ArrowDown size={15} />} New commentary
            {live.balls.length > balls.length && <span className="ml-1">({live.balls.length - balls.length})</span>}
          </button>}
        </div>
      </div>
    </section>
  );
}

