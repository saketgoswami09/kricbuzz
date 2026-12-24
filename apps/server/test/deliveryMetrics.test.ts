import { expect, it } from "vitest";
import { measureDelivery, measureIntervals } from "./deliveryMetrics.js";

it("checks every commit gap and the end of the observation window", () => {
  expect(measureIntervals(commits, 0, 12000)).toMatchObject({ overLimit: 0, maxMs: 3000 });
  const delayed = commits.map(c => ({ ...c }));
  delayed[1].committedMs++;
  expect(measureIntervals(delayed, 0, 12011)).toMatchObject({ overLimit: 2, maxMs: 3001 });
  expect(measureIntervals([], 0, 12000).overLimit).toBe(1);
});

const commits = Array.from({ length: 4 }, (_, index) => ({
  seq: index + 1, tickMs: index * 3000, committedMs: index * 3000 + 10
}));

it("uses nearest-rank p95 across live receipts and rejects even one over 1000 ms", () => {
  const clients = Array.from({ length: 20 }, (_, index) => ({
    received: [{ seq: 1, receivedMs: 10 + index + 1, port: 3100 }]
  }));
  clients[19].received[0].receivedMs = 1010;
  expect(measureDelivery(commits.slice(0, 1), clients)).toMatchObject({
    passed: true, live: { count: 20, p95Ms: 19, maxMs: 1000, late: 0 }, maxTickToReceiveMs: 1010
  });
  clients[19].received[0].receivedMs += 0.01;
  expect(measureDelivery(commits.slice(0, 1), clients)).toMatchObject({
    passed: false, live: { late: 1 }
  });
});

it("counts missing, duplicate and reordered sequences per client even with equal frame totals", () => {
  const clients = [[1, 3, 3, 4], [1, 3, 2, 4]].map(seqs => ({
    received: seqs.map(seq => ({ seq, receivedMs: commits[seq - 1].committedMs + 5, port: 3100 }))
  }));
  expect(measureDelivery(commits, clients)).toMatchObject({
    passed: false, missed: 1, duplicates: 1, outOfOrder: 1
  });
});

it("times only the disconnected client's backlog from reconnect and checks the live handoff", () => {
  const received = commits.map(({ seq, committedMs }) => ({ seq, receivedMs: committedMs + 5, port: 3100 }));
  const resumed = {
    replay: { since: 1, through: 3, startedMs: 7000 },
    received: [received[0], { ...received[1], receivedMs: 7010 }, { ...received[2], receivedMs: 7012 }, received[3]]
  };
  expect(measureDelivery(commits, [{ received }, resumed])).toMatchObject({
    passed: true, live: { count: 6, maxMs: 5 }, replay: { count: 2, maxMs: 12 }
  });
  resumed.received.splice(2, 1);
  expect(measureDelivery(commits, [resumed])).toMatchObject({ passed: false, missed: 1 });
});

it("attributes live latency to the receiving port across a server switch and excludes replay", () => {
  const received = [
    { seq: 1, receivedMs: 13, port: 3100 },
    { seq: 2, receivedMs: 7010, port: 3200 },
    { seq: 3, receivedMs: 7011, port: 3200 },
    { seq: 4, receivedMs: 9017, port: 3200 }
  ];
  const client = { replay: { since: 1, through: 3, startedMs: 7000 }, received };
  expect(measureDelivery(commits, [client])).toMatchObject({
    passed: true, live: { count: 2 }, replay: { count: 2, maxMs: 11 },
    liveByPort: {
      3100: { count: 1, p95Ms: 3, maxMs: 3, late: 0 },
      3200: { count: 1, p95Ms: 7, maxMs: 7, late: 0 }
    }
  });
  received[3].receivedMs = 10011;
  expect(measureDelivery(commits, [client])).toMatchObject({
    passed: false, liveByPort: { 3200: { late: 1 } }
  });
});

it("fails on uncommitted sequences, impossible timing or no live observations", () => {
  for (const received of [[{ seq: 5, receivedMs: 5, port: 3100 }], [{ seq: 1, receivedMs: 5, port: 3100 }], []]) {
    expect(measureDelivery(commits.slice(0, 1), [{ received }]).passed).toBe(false);
  }
});
