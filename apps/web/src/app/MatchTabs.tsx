import { ClipboardList, MessageCircle, Radio, Trophy } from "lucide-react";
import type { ReactNode } from "react";

const tabs = [
  { name: "Live commentary", icon: Radio },
  { name: "Live chat", icon: MessageCircle },
  { name: "Leaderboard", icon: Trophy },
  { name: "Scorecard", icon: ClipboardList }
] as const;
export type MatchTab = typeof tabs[number]["name"];

export function MatchTabs({ active, select, panels }: {
  active: MatchTab;
  select: (tab: MatchTab) => void;
  panels: Record<MatchTab, ReactNode>;
}) {
  return (
    <div id="match-details" className="match-workspace min-w-0">
      <div role="tablist" aria-label="Match details" className="match-tablist grid grid-cols-4 overflow-hidden border border-rule bg-white">
        {tabs.map(({ name, icon: Icon }, i) => (
          <button key={name} role="tab" id={name.replace(" ", "-") + "-tab"} aria-controls={name.replace(" ", "-") + "-panel"}
            aria-label={name} aria-selected={active === name} tabIndex={active === name ? 0 : -1}
            className="flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 border-b-2 border-transparent text-xs font-semibold text-muted hover:bg-mint focus-visible:-outline-offset-4 aria-selected:border-pitch aria-selected:bg-mint aria-selected:text-pitch lg:flex-row lg:gap-2 lg:text-sm"
            onClick={() => select(name)}
            onKeyDown={event => {
              const next = event.key === "ArrowRight" ? (i + 1) % tabs.length :
                event.key === "ArrowLeft" ? (i + tabs.length - 1) % tabs.length :
                event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
              if (next === null) return;
              event.preventDefault();
              select(tabs[next].name);
              document.getElementById(tabs[next].name.replace(" ", "-") + "-tab")?.focus();
            }}>
            <Icon size={17} aria-hidden="true" />
            <span>{name === "Live commentary" ? <><span className="match-tab-prefix">Live </span>commentary</> : name}</span>
          </button>
        ))}
      </div>
      {tabs.map(({ name }) => (
        <div key={name} role="tabpanel" id={name.replace(" ", "-") + "-panel"} aria-labelledby={name.replace(" ", "-") + "-tab"}
          hidden={active !== name} tabIndex={0} className="match-panel focus-visible:-outline-offset-4">
          {panels[name]}
        </div>
      ))}
    </div>
  );
}
