import { Pool } from "pg";
import { ballPublisher, createBallRedis } from "./ballEvents.js";
import { runSimulator } from "./simulatorRunner.js";

const pool = new Pool({
  connectionString: process.env.KRIKBUZZ_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz"
});
const controller = new AbortController();
const publisher = createBallRedis();
const durationMs = Number(process.env.SIMULATOR_DURATION_MS ?? 0);
if (durationMs > 0) setTimeout(() => controller.abort(), durationMs);
process.once("SIGINT", () => controller.abort());
process.once("SIGTERM", () => controller.abort());

try {
  await runSimulator(pool, controller.signal, ballPublisher(publisher));
} finally {
  publisher.destroy();
  await pool.end();
}
