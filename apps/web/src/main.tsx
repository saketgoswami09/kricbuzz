import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { followDemo, type MatchState } from "./match/followDemo";
import "./styles.css";
import { MatchCentre } from "./app/MatchCentre";

function App() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<MatchState>({ connection: "loading", balls: [], leaderboard: "loading", chat: [] });
  useEffect(() => followDemo(setState), [attempt]);

  return <MatchCentre state={state} retry={() => setAttempt(n => n + 1)} />;
}

createRoot(document.getElementById("root")!).render(<App />);
