import { CalendarDays, ClipboardList, MessageCircle, Radio, Trophy } from "lucide-react";

const icons = {
  Matches: CalendarDays,
  Live: Radio,
  Chat: MessageCircle,
  Ranks: Trophy,
  Scorecard: ClipboardList
};
export type View = keyof typeof icons;

export function Navigation({ view, select }: { view: View; select: (next: View) => void }) {
  return (
    <nav aria-label="Match panels" className="fixed inset-x-0 bottom-0 z-10 flex border-t border-rule bg-white pb-[env(safe-area-inset-bottom)] md:static md:ml-8 md:border-none md:pb-0">
      {(Object.keys(icons) as View[]).map(key => {
        const Icon = icons[key];
        return (
        <button key={key} aria-pressed={view === key} onClick={() => select(key)}
          aria-label={key === "Ranks" ? "Ranks and predictions" : undefined}
          className={`flex h-16 min-w-0 flex-1 max-[360px]:text-[11px] flex-col items-center justify-center gap-1 border-t-[3px] border-transparent text-xs font-semibold text-muted hover:bg-mint focus-visible:-outline-offset-4 aria-pressed:border-grass aria-pressed:text-pitch md:h-[68px] md:flex-none md:flex-row md:gap-2 md:border-t-0 md:border-b-[3px] md:px-4 md:text-sm ${key === "Live" && view !== "Matches" && view !== "Live" ? "md:border-grass md:text-pitch" : key === "Matches" || key === "Live" ? "" : "md:hidden"}`}>
          <Icon size={21} strokeWidth={1.8} aria-hidden="true" />
          {key}
        </button>
      ); })}
    </nav>
  );
}

