import { Pool } from "pg";
import { resetMatch } from "./resetDemo.js";

const pool = new Pool({
  connectionString: process.env.KRIKBUZZ_DATABASE_URL ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz"
});

try {
  const deleted = await resetMatch(pool, "demo");
  console.log(`Reset demo: deleted ${deleted} balls; innings is 1 and status is live.`);
} finally {
  await pool.end();
}
