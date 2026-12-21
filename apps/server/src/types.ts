export type BallRow = {
  runsBat: number;
  extrasType: "none" | "wide" | "no_ball" | "bye" | "leg_bye";
  extrasRuns: number;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
};
