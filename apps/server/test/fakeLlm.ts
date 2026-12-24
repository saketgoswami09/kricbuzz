import { vi } from "vitest";
import type { LlmClient } from "../src/llm.js";

export function fakeLlm() {
  return {
    commentary: vi.fn<LlmClient["commentary"]>(async lines => ({ text: lines[0] })),
    answerQuestion: vi.fn<LlmClient["answerQuestion"]>(async (_, answers) => ({ answer: answers[0] })),
    moderateChat: vi.fn<LlmClient["moderateChat"]>(async () => ({ decision: "allow" }))
  };
}
