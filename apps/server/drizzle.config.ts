import { defineConfig } from "drizzle-kit";

const url = process.env.KRIKBUZZ_DATABASE_URL_UNPOOLED
  ?? process.env.KRIKBUZZ_DATABASE_URL
  ?? "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz";
let hostname: string;
try {
  hostname = new URL(url).hostname;
} catch {
  throw new Error("Invalid migration database URL.");
}
if (hostname.endsWith(".neon.tech") && hostname.split(".")[0].endsWith("-pooler")) {
  throw new Error("Migrations require a direct Neon connection. Set KRIKBUZZ_DATABASE_URL_UNPOOLED.");
}

export default defineConfig({
  schema: "./src/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url
  }
});
