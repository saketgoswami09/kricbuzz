import type { balls } from "./schema.js";

export type BallRow = Pick<
  typeof balls.$inferSelect,
  "runsBat" | "extrasType" | "extrasRuns" | "isLegal" | "isWicket" | "wicketType"
> & Partial<Pick<typeof balls.$inferSelect, "freeHit">>;
