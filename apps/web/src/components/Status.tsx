import type { MatchState } from "../match/followDemo";

export const labels = {
  replaying: "Replaying", loading: "Loading", error: "Unavailable", connecting: "Connecting",
  live: "Live", disconnected: "Disconnected", reconnecting: "Reconnecting"
};

export function Status({ connection }: Pick<MatchState, "connection">) {
  return <span role="status" className="status" data-state={connection}>
    <span className="size-1.5 rounded-full bg-current" />{labels[connection]}
  </span>;
}

