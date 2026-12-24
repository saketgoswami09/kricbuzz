export type Commit = { seq: number; tickMs?: number; committedMs: number };
export type ClientTrace = {
  received: { seq: number; receivedMs: number; port: number }[];
  replay?: { since: number; through: number; startedMs: number };
};

export function measureIntervals(commits: Commit[], start: number, end: number) {
  const times = [start, ...commits.map(c => c.committedMs), end];
  const gaps = times.slice(1).map((time, i) => time - times[i]);
  return { maxMs: Math.max(...gaps), overLimit: gaps.filter(ms => ms > 3000).length, gaps };
}

function summarize(times: number[]) {
  times.sort((a, b) => a - b);
  return {
    count: times.length,
    p95Ms: times[Math.ceil(times.length * 0.95) - 1] ?? null,
    maxMs: times.at(-1) ?? null,
    late: times.filter(ms => ms > 1000).length
  };
}

export function measureDelivery(commits: Commit[], clients: ClientTrace[]) {
  const expected = new Map(commits.map(commit => [commit.seq, commit]));
  const liveTimes: number[] = [];
  const byPort: Record<number, number[]> = {};
  const replayTimes: number[] = [];
  let maxTickToReceiveMs: number | undefined;
  let missed = 0;
  let duplicates = 0;
  let outOfOrder = 0;
  let invalid = 0;
  for (const { received, replay } of clients) {
    const seen = new Set<number>();
    let highest = 0;
    for (const { seq, receivedMs, port } of received) {
      const commit = expected.get(seq);
      if (!commit) {
        invalid++;
        continue;
      }
      if (seen.has(seq)) {
        duplicates++;
        continue;
      }
      seen.add(seq);
      if (seq < highest) outOfOrder++;
      highest = Math.max(highest, seq);
      const backlog = replay && seq > replay.since && seq <= replay.through;
      const ms = receivedMs - (backlog ? replay.startedMs : commit.committedMs);
      if (!Number.isFinite(ms) || ms < 0) invalid++;
      if (backlog) {
        replayTimes.push(ms);
      } else {
        liveTimes.push(ms);
        (byPort[port] ??= []).push(ms);
        if (commit.tickMs !== undefined) {
          maxTickToReceiveMs = Math.max(maxTickToReceiveMs ?? 0, receivedMs - commit.tickMs);
        }
      }
    }
    missed += expected.size - seen.size;
  }
  const live = summarize(liveTimes);
  const liveByPort = Object.fromEntries(Object.entries(byPort).map(([port, times]) => [port, summarize(times)]));
  const replay = summarize(replayTimes);
  return {
    live, liveByPort, replay, maxTickToReceiveMs, missed, duplicates, outOfOrder, invalid,
    passed: live.count > 0 && !missed && !duplicates && !outOfOrder && !invalid && !live.late && !replay.late
  };
}
