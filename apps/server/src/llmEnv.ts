import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

export function loadLlmEnv(env: NodeJS.ProcessEnv) {
  const path = fileURLToPath(new URL("../../../.env", import.meta.url));
  let file: NodeJS.ProcessEnv = {};
  try {
    file = parseEnv(readFileSync(path, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  return {
    LLM_PROVIDER: env.LLM_PROVIDER ?? file.LLM_PROVIDER,
    LLM_API_KEY: env.LLM_API_KEY ?? file.LLM_API_KEY,
    LLM_MODEL: env.LLM_MODEL ?? file.LLM_MODEL,
    LLM_BASE_URL: env.LLM_BASE_URL ?? file.LLM_BASE_URL
  };
}
