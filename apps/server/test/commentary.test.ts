import { afterEach, expect, it, vi } from "vitest";
import { createCommentaryPublisher } from "../src/commentary.js";
import type { balls } from "../src/schema.js";
import { fakeLlm } from "./fakeLlm.js";

const ball: typeof balls.$inferSelect = {
  id: 51, matchId: "test", seq: 17, innings: 2, over: 0, ballInOver: 3,
  bowler: "B", batter: "A", nonStriker: "C", freeHit: false, runsBat: 0, extrasType: "no_ball", extrasRuns: 1,
  isLegal: false, isWicket: true, wicketType: "caught", createdAt: new Date()
};
const fallback = "B to A, no-ball, 1 run.";

afterEach(() => vi.useRealTimers());

it("reuses only the wording choice for equivalent simulator outcomes and renews the daily budget", async () => {
  vi.useFakeTimers();
  const llm = fakeLlm();
  llm.commentary.mockImplementation(async lines => ({ text: lines[1] }));
  const publish = vi.fn().mockResolvedValue(1);
  const comment = createCommentaryPublisher({ publish }, llm, { dailyLimit: 2 });
  await comment(ball);
  await comment({ ...ball, seq: 18, batter: "D", bowler: "E" });
  expect(llm.commentary).toHaveBeenCalledTimes(1);
  expect(publish).toHaveBeenLastCalledWith("krikbuzz:commentary",
    JSON.stringify({ matchId: "test", seq: 18, text: "No-ball, 1 run as D faces E." }));
  await comment({ ...ball, seq: 19, wicketType: "run_out" });
  expect(llm.commentary).toHaveBeenCalledTimes(2);
  await comment({ ...ball, seq: 20, runsBat: 2 });
  expect(llm.commentary).toHaveBeenCalledTimes(2);
  expect(publish).toHaveBeenLastCalledWith("krikbuzz:commentary",
    JSON.stringify({ matchId: "test", seq: 20, text: "B to A, no-ball, 3 runs." }));
  await vi.advanceTimersByTimeAsync(86_400_000);
  await comment({ ...ball, seq: 21 });
  expect(llm.commentary).toHaveBeenCalledTimes(3);
});

it("keeps publishing locally during provider cooldown and retries without caching failures", async () => {
  vi.useFakeTimers();
  const llm = fakeLlm();
  llm.commentary.mockRejectedValueOnce(new Error("rate limited"));
  const publish = vi.fn().mockResolvedValue(1);
  const comment = createCommentaryPublisher({ publish }, llm, { dailyLimit: 3 });
  await comment(ball);
  await vi.advanceTimersByTimeAsync(2750);
  await comment({ ...ball, seq: 18 });
  expect(llm.commentary).toHaveBeenCalledTimes(1);
  expect(publish).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(900_000);
  await comment({ ...ball, seq: 19 });
  await comment({ ...ball, seq: 20 });
  expect(llm.commentary).toHaveBeenCalledTimes(2);
  expect(publish).toHaveBeenCalledTimes(4);
});

it("identifies a free hit without announcing a disallowed wicket", async () => {
  const publish = vi.fn().mockResolvedValue(1);
  await createCommentaryPublisher({ publish })({
    ...ball, freeHit: true, extrasType: "none", extrasRuns: 0, isLegal: true
  });
  expect(publish).toHaveBeenCalledWith("krikbuzz:commentary",
    JSON.stringify({ matchId: "test", seq: 17, text: "B to A, free hit, no run." }));
});

it("uses only counted wickets and total runs from the committed delivery", async () => {
  const llm = fakeLlm();
  const publish = vi.fn().mockResolvedValue(1);
  const comment = createCommentaryPublisher({ publish }, llm);
  await comment(ball);
  expect(llm.commentary).toHaveBeenCalledWith([fallback, "No-ball, 1 run as A faces B."]);
  expect(publish).toHaveBeenCalledExactlyOnceWith("krikbuzz:commentary",
    JSON.stringify({ matchId: "test", seq: 17, text: fallback }));
  await comment({ ...ball, seq: 18, runsBat: 2, wicketType: "run_out" });
  expect(llm.commentary.mock.calls[1][0][0]).toBe("B to A, no-ball, 3 runs and a wicket.");
});

it.each(["missing", "failure", "invented", "timeout"])("publishes one verified fallback for %s", async mode => {
  vi.useFakeTimers();
  const llm = fakeLlm();
  const publish = vi.fn().mockResolvedValue(1);
  if (mode === "failure") llm.commentary.mockRejectedValueOnce(new Error("unavailable"));
  if (mode === "invented") llm.commentary.mockResolvedValueOnce({ text: "Six over cover!" });
  let release!: () => void;
  if (mode === "timeout") llm.commentary.mockImplementationOnce(lines =>
    new Promise(resolve => { release = () => resolve({ text: lines[1] }); }));
  const comment = createCommentaryPublisher({ publish }, mode === "missing" ? undefined : llm);
  const pending = comment(ball);
  await vi.advanceTimersByTimeAsync(3000);
  expect(publish).toHaveBeenCalledTimes(1);
  await pending;
  if (mode === "timeout") release();
  await vi.runAllTimersAsync();
  expect(publish).toHaveBeenCalledExactlyOnceWith("krikbuzz:commentary",
    JSON.stringify({ matchId: "test", seq: 17, text: fallback }));
});
