import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { createApp } from "./app.js";
import { ballPublisher, createBallRedis } from "./ballEvents.js";
import { attachBallHub } from "./ballHub.js";
import { createBallStore } from "./ballStore.js";
import { createLlmClient } from "./llm.js";
import { loadLlmEnv } from "./llmEnv.js";
import { createPush } from "./push.js";

const webRoot = process.env.NODE_ENV === "production"
  ? fileURLToPath(new URL("../../web/dist/", import.meta.url)) : undefined;
if (webRoot && !existsSync(new URL("../../web/dist/index.html", import.meta.url))) {
  throw new Error("Frontend build missing. Run npm run build before starting the production server.");
}

const pool = new Pool({
  connectionString: process.env.KRIKBUZZ_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz"
});
const publisher = createBallRedis();
const llm = createLlmClient(loadLlmEnv(process.env));
const push = createPush(pool, process.env);
const server = createServer(createApp(pool, ballPublisher(publisher), { redis: publisher, llm, webRoot, push }));
const stopHub = attachBallHub(server, createBallStore(drizzle(pool)), { subscriber: createBallRedis() });
server.listen(Number(process.env.PORT ?? 3000), "0.0.0.0");

function shutdown() {
  stopHub();
  server.close(async () => {
    publisher.destroy();
    await pool.end();
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
