import { vi } from "vitest";
import type { LlmClient } from "../src/llm.js";

export function fakeLlm() {
  return {
    moderateChat: vi.fn<LlmClient["moderateChat"]>(async () => ({ decision: "allow" }))
  };
}
