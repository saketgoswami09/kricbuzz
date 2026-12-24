import { createServer } from "node:http";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { createApp } from "./app.js";
import { attachBallHub } from "./ballHub.js";
import { createBallStore } from "./ballStore.js";

const pool = new Pool({
  connectionString: process.env.KRIKBUZZ_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz"
});
const server = createServer(createApp(pool));
const stopHub = attachBallHub(server, createBallStore(drizzle(pool)));
server.listen(Number(process.env.PORT ?? 3000));

function shutdown() {
  stopHub();
  server.close(async () => {
    await pool.end();
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
