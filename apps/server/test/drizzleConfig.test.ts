import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("uses the direct migration URL ahead of the pooled runtime URL", async () => {
  vi.stubEnv("KRIKBUZZ_DATABASE_URL_UNPOOLED", "postgres://test:test@ep-test.example/db");
  vi.stubEnv("KRIKBUZZ_DATABASE_URL", "postgres://test:test@ep-test-pooler.aws.neon.tech/db");
  const { default: config } = await import("../drizzle.config.js");
  expect(config).toMatchObject({ dbCredentials: { url: "postgres://test:test@ep-test.example/db" } });
});

it("preserves the local migration fallback", async () => {
  vi.stubEnv("KRIKBUZZ_DATABASE_URL_UNPOOLED", undefined);
  vi.stubEnv("KRIKBUZZ_DATABASE_URL", undefined);
  const { default: config } = await import("../drizzle.config.js");
  expect(config).toMatchObject({ dbCredentials: { url: "postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz" } });
});

it("rejects pooled Neon migrations without including credentials in the error", async () => {
  vi.stubEnv("KRIKBUZZ_DATABASE_URL_UNPOOLED", undefined);
  vi.stubEnv("KRIKBUZZ_DATABASE_URL", "postgres://test:private-password@ep-test-pooler.aws.neon.tech/db");
  await expect(import("../drizzle.config.js")).rejects.toThrow(
    "Migrations require a direct Neon connection. Set KRIKBUZZ_DATABASE_URL_UNPOOLED."
  );
});

it("reports invalid migration URLs without echoing their contents", async () => {
  vi.stubEnv("KRIKBUZZ_DATABASE_URL_UNPOOLED", "private-invalid-connection");
  await expect(import("../drizzle.config.js")).rejects.toThrow("Invalid migration database URL.");
});
