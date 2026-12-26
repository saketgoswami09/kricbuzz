import { Pool } from "pg";
import { ballPublisher, createBallRedis } from "./ballEvents.js";
import { createCommentaryPublisher } from "./commentary.js";
import { createLlmClient } from "./llm.js";
import { loadLlmEnv } from "./llmEnv.js";
import { runSimulator } from "./simulatorRunner.js";
import { createPush } from "./push.js";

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
  const llm = createLlmClient(loadLlmEnv(process.env));
  const comment = createCommentaryPublisher(publisher, llm, { dailyLimit: 80 });
  const push = createPush(pool, process.env);
  await runSimulator(pool, controller.signal, ballPublisher(publisher), comment, "demo", push?.notify);
} finally {
  publisher.destroy();
  await pool.end();
}
