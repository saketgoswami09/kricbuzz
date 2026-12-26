import type { Country } from "./CountryFlag";

export type SampleFixture = {
  format: string;
  venue: string;
  teams: [Country, Country];
} & ({
  kind: "upcoming";
  date: string;
  time: string;
} | {
  kind: "result";
  scores: [string, string];
  overs: [string, string];
  winner: Country;
  player: string;
  figures: string;
  balls: string;
});

// Illustrative fixtures only. These never subscribe to the live match feed.
export const sampleFixtures: SampleFixture[] = [
  {
    kind: "upcoming", format: "2nd T20I", venue: "Bengaluru",
    teams: ["India", "Australia"], date: "12 January", time: "7:00 PM IST"
  },
  {
    kind: "result", format: "3rd ODI", venue: "London",
    teams: ["India", "England"], scores: ["287/8", "288/6"], overs: ["50", "49.2"],
    winner: "England", player: "Harry Brook", figures: "93*", balls: "81 balls"
  },
  {
    kind: "upcoming", format: "Group A · T20I", venue: "Dubai",
    teams: ["India", "Pakistan"], date: "21 February", time: "7:30 PM IST"
  },
  {
    kind: "result", format: "1st T20I", venue: "Durban",
    teams: ["India", "South Africa"], scores: ["183/5", "174/9"], overs: ["20", "20"],
    winner: "India", player: "Arshdeep Singh", figures: "4/24", balls: "4 overs"
  },
  {
    kind: "upcoming", format: "1st ODI", venue: "Auckland",
    teams: ["India", "New Zealand"], date: "15 March", time: "6:30 AM IST"
  },
  {
    kind: "result", format: "2nd ODI", venue: "Colombo",
    teams: ["India", "Sri Lanka"], scores: ["269/7", "248/10"], overs: ["50", "48.3"],
    winner: "India", player: "Shubman Gill", figures: "112", balls: "118 balls"
  }
];
