type Team = "IND" | "AUS" | "SL" | "ENG";

export type SampleFixture = {
  title: string;
  venue: string;
  teams: [Team, Team];
} & ({
  kind: "upcoming";
  date: string;
  time: string;
  forecast: [number, number, number];
} | {
  kind: "result";
  scores: [string, string];
  overs: [string, string];
  winner: string;
  player: string;
  figures: string;
  balls: string;
});

// Static previews only. These are never used as match IDs or passed to the live feed.
export const sampleFixtures: SampleFixture[] = [
  {
    kind: "upcoming", title: "1st T20 · India vs Australia", venue: "Bangalore",
    teams: ["IND", "AUS"], date: "27 February", time: "7:00 PM IST", forecast: [60, 1, 39]
  },
  {
    kind: "result", title: "1st ODI · Sri Lanka vs England", venue: "Kennington Oval",
    teams: ["SL", "ENG"], scores: ["250/8", "254/5"], overs: ["50", "48.1"],
    winner: "England", player: "Ben Stokes", figures: "5/37", balls: "7.3 overs"
  },
  {
    kind: "upcoming", title: "2nd T20 · India vs Australia", venue: "Mumbai",
    teams: ["IND", "AUS"], date: "2 March", time: "7:00 PM IST", forecast: [52, 2, 46]
  },
  {
    kind: "result", title: "2nd ODI · Sri Lanka vs England", venue: "Lord’s",
    teams: ["SL", "ENG"], scores: ["282/6", "266/9"], overs: ["50", "50"],
    winner: "Sri Lanka", player: "Kusal Mendis", figures: "106", balls: "97 balls"
  },
  {
    kind: "upcoming", title: "3rd T20 · India vs Australia", venue: "Chennai",
    teams: ["IND", "AUS"], date: "5 March", time: "7:00 PM IST", forecast: [48, 1, 51]
  },
  {
    kind: "result", title: "3rd ODI · Sri Lanka vs England", venue: "Headingley",
    teams: ["ENG", "SL"], scores: ["298/7", "271/10"], overs: ["50", "47.4"],
    winner: "England", player: "Adil Rashid", figures: "4/42", balls: "10 overs"
  }
];
