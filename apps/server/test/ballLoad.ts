import assert from "node:assert/strict";
import { fork, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { WebSocket } from "ws";
import { ballPublisher, createBallRedis } from "../src/ballEvents.js";
import { createBallStore } from "../src/ballStore.js";
import { createCommentaryPublisher } from "../src/commentary.js";
import { balls, matches } from "../src/schema.js";
import { createSimulatorRunner, runSimulator } from "../src/simulatorRunner.js";
import { measureDelivery, measureIntervals, type ClientTrace, type Commit } from "./deliveryMetrics.js";
import { listen, poolOptions, redisUrl } from "./deliveryServer.js";
import { redisProxy } from "./redisInterruption.js";

const soak = process.argv.includes("--soak");
const distributed = soak || process.argv.includes("--distributed");
const proxy = soak ? await redisProxy() : undefined;
const url = proxy?.url ?? redisUrl;
const duration = process.argv.includes("--smoke") ? 30000 : 1800000;
const disconnectAfter = distributed ? 6 : 4;
const pool = new Pool(poolOptions);
const db = drizzle(pool);
const matchId = `load-${randomUUID()}`;
const channel = `test:balls:${matchId}`;
const publisher = createBallRedis(url);
const publish = ballPublisher(publisher, channel);
const store = createBallStore(db);
const stopServers: (() => void)[] = [];
const children = new Map<number, ChildProcess>();
const commits: Commit[] = [];
const clients: ClientTrace[] = Array.from({ length: 50 }, () => ({ received: [] }));
const sockets = new Set<WebSocket>();
const errors: string[] = [];

async function startInstance() {
  if (!distributed) {
    const instance = await listen(channel, pool, publisher);
    stopServers.push(instance.close);
    return instance.port;
  }
  const child = fork(new URL("./deliveryServer.ts", import.meta.url), [channel, url], {
    execArgv: ["--import", "tsx"]
  });
  stopServers.push(() => { if (child.connected) child.disconnect(); });
  const [port] = await Promise.race([
    once(child, "message", { signal: AbortSignal.timeout(15000) }),
    once(child, "exit").then(([code]) => { throw new Error(`Server exited with code ${code}`); })
  ]);
  assert(typeof port === "number" && port > 0);
  children.set(port, child);
  child.once("exit", () => {
    if (children.delete(port)) errors.push(`Unexpected server exit on port ${port}`);
  });
  return port;
}

async function connect(port: number, client: ClientTrace, since = 0) {
  const url = `ws://127.0.0.1:${port}/ws`;
  const socket = new WebSocket(`${url}?matchId=${matchId}&since=${since}`, { handshakeTimeout: 5000 });
  sockets.add(socket);
  socket.on("error", error => errors.push(error.message));
  socket.on("close", code => {
    if (sockets.delete(socket)) errors.push(`Unexpected close ${code}`);
  });
  socket.on("message", data => {
    const receivedMs = performance.now();
    const frame = JSON.parse(data.toString());
    if (frame.type !== "ball") return;
    if (frame.matchId !== matchId) errors.push("Wrong match");
    client.received.push({ seq: frame.seq, receivedMs, port });
  });
  await once(socket, "open");
  return socket;
}

async function waitForSubscribers(count: number) {
  const deadline = performance.now() + 15000;
  while (!publisher.isReady || (await publisher.pubSubNumSub(channel))[channel] !== count) {
    assert(performance.now() < deadline, "Redis subscription unavailable");
    await delay(25);
  }
}

async function runSoak(ports: number[], connections: WebSocket[]) {
  assert(proxy);
  const controller = new AbortController();
  const trace = join(tmpdir(), `krikbuzz-soak-${matchId}.json`);
  const samples: object[] = [];
  const failedPublishes: number[] = [];
  const events: Record<string, number> = {};
  const start = performance.now();
  let end = start;
  let interruption: string | undefined;
  let offline = false;
  let restarted = false;
  let restored = false;
  let nextSample = start;
  const timer = setTimeout(() => controller.abort(), duration);
  const writer = runSimulator(pool, controller.signal, async event => {
    const committedMs = performance.now();
    commits.push({ seq: event.seq, committedMs });
    try {
      await publish(event);
    } catch (error) {
      failedPublishes.push(event.seq);
      if (!offline) errors.push(String(error));
      throw error;
    }
  }, createCommentaryPublisher(publisher), matchId).catch(error => {
    errors.push(`Simulator stopped: ${error}`);
    controller.abort();
  });

  async function sample() {
    const now = performance.now();
    const servers = await Promise.all([...children].map(async ([port, child]) => {
      const response = once(child, "message", { signal: AbortSignal.timeout(5000) });
      child.send("health");
      const [health] = await response as [ReturnType<Awaited<ReturnType<typeof listen>>["health"]>];
      return { port, pid: child.pid, ...health };
    }));
    const pg = await pool.query("select 1");
    const subscribers = publisher.isReady ? (await publisher.pubSubNumSub(channel))[channel] : 0;
    const state = {
      elapsedMs: now - start, seq: commits.length, rss: process.memoryUsage.rss(),
      sockets: sockets.size, servers, pg: pg.rowCount === 1, pgConnections: pool.totalCount,
      pgWaiting: pool.waitingCount, redis: publisher.isReady, subscribers
    };
    samples.push(state);
    if (!offline && (subscribers !== 2 || servers.some(s => !s.publisher || !s.subscriber))) {
      errors.push(`Redis health check failed at ball ${commits.length}`);
    }
    if (!state.pg) errors.push("PostgreSQL health check failed");
    console.log(JSON.stringify(state));
  }

  async function restart() {
    const old = children.get(ports[0])!;
    const closed = connections.slice(0, 25).map(socket => {
      sockets.delete(socket);
      return once(socket, "close", { signal: AbortSignal.timeout(5000) });
    });
    children.delete(ports[0]);
    const exit = once(old, "exit");
    old.disconnect();
    await Promise.all([...closed, exit]);
    events.stopped = performance.now();
    const port = await startInstance();
    ports.push(port);
    await waitForSubscribers(2);
    while (commits.length < events.beforeRestart + 2 && !controller.signal.aborted) await delay(25);
    await Promise.all(clients.slice(0, 25).map(async client => {
      const since = client.received.at(-1)?.seq ?? 0;
      if (since !== events.beforeRestart) errors.push(`Unexpected restart cursor ${since}`);
      client.replay = { since, through: commits.length, startedMs: performance.now() };
      await connect(port, client, since);
    }));
    events.reconnected = performance.now();
    await sample();
  }

  console.log(`Soak trace: ${trace}`);
  try {
    while (!controller.signal.aborted) {
      const now = performance.now();
      if (now >= nextSample) {
        await sample();
        nextSample += 60000;
      }
      if (!restarted && now - start >= duration / 3 && now - commits.at(-1)!.committedMs > 1100) {
        restarted = true;
        events.beforeRestart = commits.length;
        await restart();
      }
      if (!offline && !restored && now - start >= duration * 2 / 3) {
        events.redisDown = now;
        offline = true;
        proxy.interrupt();
        await delay(300);
        await sample();
      }
      if (offline && now - events.redisDown >= 8000) {
        proxy.restore();
        await waitForSubscribers(2);
        events.redisReady = performance.now();
        offline = false;
        restored = true;
        await sample();
      }
      await delay(50);
    }
  } catch (error) {
    interruption = String(error);
  } finally {
    end = performance.now();
    controller.abort();
    clearTimeout(timer);
    await writer;
  }
  await delay(1200);
  if (!interruption) await sample();
  const saved = await store.after(matchId, 0);
  if (saved.length !== commits.length || saved.some((row, i) => row.seq !== i + 1 || commits[i].seq !== row.seq)) {
    errors.push("PostgreSQL sequence mismatch");
  }
  const metrics = measureDelivery(commits, clients);
  const { gaps, ...intervals } = measureIntervals(commits, start, end);
  const recovery = measureDelivery(commits.filter(c => failedPublishes.includes(c.seq)), clients.map(client => ({
    received: client.received.filter(r => failedPublishes.includes(r.seq))
  })));
  const passed = !interruption && !errors.length && end - start >= duration && metrics.passed &&
    !intervals.overLimit && restored && recovery.passed && metrics.replay.count >= 50 &&
    clients.every(client => client.received.at(-1)!.receivedMs > events.redisReady);
  const result = {
    trace, durationMs: end - start, balls: commits.length, ports, ...metrics, intervals, events,
    failedPublishes, recovery: recovery.live, errors, interruption, passed
  };
  await writeFile(trace, JSON.stringify({ matchId, timeOrigin: performance.timeOrigin, start, end,
    commits, gaps, clients, samples, result }, null, 2));
  console.log(JSON.stringify(result, null, 2));
  if (!passed) process.exitCode = interruption ? 2 : 1;
}

async function run() {
  const ports = await Promise.all(Array.from({ length: distributed ? 2 : 1 }, startInstance));
  assert.equal(new Set(ports).size, ports.length);
  const [a, b = a] = ports;
  await waitForSubscribers(ports.length);

  const connections = await Promise.all(clients.map((client, i) => connect(i < 25 ? a : b, client)));
  if (soak) return runSoak(ports, connections);
  const [first] = connections;
  let tickMs = 0;
  const runner = createSimulatorRunner(pool, {
    matchId, comment: createCommentaryPublisher(publisher),
    async publish(event) {
      // First callback after COMMIT acknowledgment, before the Redis round trip.
      commits.push({ seq: event.seq, tickMs, committedMs: performance.now() });
      try {
        await publish(event);
      } catch (error) {
        // The runner tolerates failed notifications so SQL recovery can proceed.
        errors.push(String(error));
      }
    }
  });
  const start = performance.now();
  for (let seq = 1; seq <= disconnectAfter + 4; seq++) {
    await delay(Math.max(0, start + (seq - 1) * 3000 - performance.now()));
    tickMs = performance.now();
    assert.equal((await runner.tick()).seq, seq);
    assert.equal(commits[seq - 1]?.seq, seq);
    if (seq === disconnectAfter) {
      await delay(1500);
      sockets.delete(first);
      first.close();
      await once(first, "close", { signal: AbortSignal.timeout(5000) });
    }
    if (seq === disconnectAfter + 2) {
      await delay(1500);
      const client = clients[0];
      const since = client.received.at(-1)?.seq ?? 0;
      if (since !== disconnectAfter) errors.push(`Expected cursor ${disconnectAfter}, got ${since}`);
      client.replay = { since, through: seq, startedMs: performance.now() };
      await connect(b, client, since);
    }
  }
  // Observe the final deadline and several recovery polls before counting frames.
  await delay(1500);
  const saved = await store.after(matchId, 0);
  assert.deepEqual(saved.map(row => row.seq), commits.map(row => row.seq));
  const metrics = measureDelivery(commits, clients);
  for (const [i, client] of clients.entries()) {
    for (const { seq, port } of client.received) {
      const switched = i === 0 && seq > disconnectAfter;
      if (port !== (i >= 25 || switched ? b : a)) errors.push(`Client ${i} received ${seq} on wrong port ${port}`);
    }
  }
  const passed = metrics.passed && !errors.length && metrics.replay.count === 2;
  const result = { ports, ...metrics, errors, passed };
  const trace = join(tmpdir(), `krikbuzz-${matchId}.json`);
  await writeFile(trace, JSON.stringify({ matchId, timeOrigin: performance.timeOrigin, commits, clients, result }, null, 2));
  console.log(JSON.stringify({ trace, clients: clients.length, balls: commits.length, ...result }, null, 2));
  if (!passed) process.exitCode = 1;
}

let inserted = false;
try {
  await db.insert(matches).values({ id: matchId, status: "live", currentInnings: 1 });
  inserted = true;
  await run();
} finally {
  for (const socket of sockets) socket.terminate();
  children.clear();
  for (const stop of stopServers) stop();
  publisher.destroy();
  proxy?.close();
  try {
    if (inserted) {
      await db.transaction(async tx => {
        await tx.delete(balls).where(eq(balls.matchId, matchId));
        await tx.delete(matches).where(eq(matches.id, matchId));
      });
    }
  } finally {
    await pool.end();
  }
}
