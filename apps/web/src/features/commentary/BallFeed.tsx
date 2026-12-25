import "./commentary.css";
import { useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { labels } from "../../components/Status";
import type { MatchState } from "../../match/followDemo";
import { inningsLabel } from "../../match/presentation";
import { CommentaryOver } from "./CommentaryOver";
import { groupOvers, type FeedState } from "./groupOvers";

const pageSize = 6;

export function BallFeed({ visible, connection, ...live }: FeedState & Pick<MatchState, "connection"> & { visible: boolean }) {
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
    if (visible && !paused && element) element.scrollTop = newest ? 0 : element.scrollHeight;
  }, [visible, balls, commentary, newest, paused]);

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
          {newest ? <ArrowDown aria-hidden="true" size={14} className="inline" /> : <ArrowUp aria-hidden="true" size={14} className="inline" />}{" "}{newest ? "Newest first" : "Oldest first"}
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

