import { Pool } from "pg";
import { createApp } from "./app.js";

const pool = new Pool({
  connectionString: process.env.KRIKBUZZ_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz"
});
const server = createApp(pool).listen(Number(process.env.PORT ?? 3000));

function shutdown() {
  server.close(async () => {
    await pool.end();
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
