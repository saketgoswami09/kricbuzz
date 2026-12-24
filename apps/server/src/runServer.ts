import { createServer } from "node:http";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { createApp } from "./app.js";
import { ballPublisher, createBallRedis } from "./ballEvents.js";
import { attachBallHub } from "./ballHub.js";
import { createBallStore } from "./ballStore.js";
import { createLlmClient } from "./llm.js";
import { loadLlmEnv } from "./llmEnv.js";

const pool = new Pool({
  connectionString: process.env.KRIKBUZZ_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz"
});
const publisher = createBallRedis();
const llm = createLlmClient(loadLlmEnv(process.env));
const server = createServer(createApp(pool, ballPublisher(publisher), { redis: publisher, llm }));
const stopHub = attachBallHub(server, createBallStore(drizzle(pool)), { subscriber: createBallRedis() });
server.listen(Number(process.env.PORT ?? 3000));

function shutdown() {
  stopHub();
  server.close(async () => {
    publisher.destroy();
    await pool.end();
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
