import { ChatComposer } from "./ChatComposer";
import type { MatchState } from "../../match/followDemo";

const chatTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

export function LiveChat({ chat, signedIn, login }: Pick<MatchState, "chat"> & { signedIn: boolean; login: () => void }) {
  return (
    <section className="panel" aria-labelledby="chat-title">
      <h2 id="chat-title" className="heading">Live chat</h2>
      <div className="text-sm">
        {signedIn ? <ChatComposer /> : (
          <button className="quiet w-full justify-start border-b border-rule" onClick={login}>Log in to send messages</button>
        )}
        {chat.length === 0 ? (
          <p className="px-4 py-3 leading-relaxed text-muted">
            New messages appear while you are connected. Earlier messages aren’t shown.
          </p>
        ) : (
          <ol className="max-h-96 divide-y divide-rule overflow-y-auto" aria-label="Newest messages first">
            {chat.slice().reverse().map(({ id, name, text, createdAt }) => (
              <li key={id} className="px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <strong className="wrap-anywhere font-semibold text-pitch">{name}</strong>
                  <time dateTime={createdAt} className="shrink-0 text-xs text-muted">
                    {chatTime.format(new Date(createdAt))}
                  </time>
                </div>
                <p className="mt-1 wrap-anywhere whitespace-pre-wrap text-ink">{text}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

