import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { createApp } from "../src/app.js";
import { ballPublisher, createBallRedis } from "../src/ballEvents.js";
import { attachBallHub } from "../src/ballHub.js";
import { createBallStore } from "../src/ballStore.js";

// Only use the loopback services in compose.yaml, including in child processes.
export const redisUrl = "redis://127.0.0.1:63791";
export const poolOptions = {
  connectionString: "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz",
  connectionTimeoutMillis: 5000
};

export async function listen(channel: string, pool: Pool, redis: ReturnType<typeof createBallRedis>, url = redisUrl) {
  const server = createServer(createApp(pool, ballPublisher(redis, channel), { redis }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const subscriber = createBallRedis(url);
  const stopHub = attachBallHub(server, createBallStore(drizzle(pool)), { subscriber, channel });
  return {
    port: address.port,
    health: () => ({
      rss: process.memoryUsage.rss(), publisher: redis.isReady, subscriber: subscriber.isReady,
      pgConnections: pool.totalCount, pgWaiting: pool.waitingCount
    }),
    close() {
      stopHub();
      server.close();
    }
  };
}

// Each distributed instance owns its pool, Redis connections and event loop.
if (import.meta.main) {
  assert(process.send && process.argv[2]);
  const pool = new Pool(poolOptions);
  const url = process.argv[3] ?? redisUrl;
  const redis = createBallRedis(url);
  const instance = await listen(process.argv[2], pool, redis, url);
  process.on("message", () => process.send?.(instance.health()));
  process.once("disconnect", async () => {
    instance.close();
    redis.destroy();
    await pool.end();
  });
  process.send(instance.port);
}
