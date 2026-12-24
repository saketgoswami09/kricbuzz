import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeEach, expect, it, vi } from "vitest";
import { loadLlmEnv } from "../src/llmEnv.js";

vi.mock("node:fs", () => ({ readFileSync: vi.fn() }));

beforeEach(() => {
  vi.mocked(readFileSync).mockReset();
});

it("reads only the LLM settings from the root .env and respects process overrides", () => {
  vi.mocked(readFileSync).mockReturnValue(
    "LLM_PROVIDER=groq\nLLM_API_KEY=test-key\nLLM_MODEL=file-model\nLLM_BASE_URL=https://file.example/v1\nPORT=9999\n"
  );
  expect(loadLlmEnv({ LLM_MODEL: "process-model" })).toEqual({
    LLM_PROVIDER: "groq", LLM_API_KEY: "test-key", LLM_MODEL: "process-model",
    LLM_BASE_URL: "https://file.example/v1"
  });
  expect(loadLlmEnv({ LLM_BASE_URL: "https://process.example/v1" }).LLM_BASE_URL)
    .toBe("https://process.example/v1");
  expect(readFileSync).toHaveBeenCalledWith(fileURLToPath(new URL("../../../.env", import.meta.url)), "utf8");
});

it("supports a missing file when settings come from the process", () => {
  vi.mocked(readFileSync).mockImplementation(() => {
    throw Object.assign(new Error("Missing file"), { code: "ENOENT" });
  });
  const env = { LLM_PROVIDER: "groq", LLM_API_KEY: "test-key", LLM_MODEL: "test-model" };
  expect(loadLlmEnv(env)).toEqual(env);
});
