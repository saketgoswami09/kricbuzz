import { ChatComposer } from "./ChatComposer";
import "./chat.css";
import type { MatchState } from "../../match/followDemo";
import { matchId } from "../../match/match";
import { useLayoutEffect, useRef } from "react";

const chatTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

function ChatMessage({ name, text, createdAt, sample = false }: {
  name: string; text: string; createdAt?: string; sample?: boolean;
}) {
  const initials = name.trim().split(/\s+/u).slice(0, 2).map(part => Array.from(part)[0] ?? "").join("").toUpperCase() || "?";
  return <>
    <span className="chat-avatar" aria-hidden="true">{initials}</span>
    <div className="chat-message-body">
      <div className="chat-message-meta">
        <strong className="chat-message-name wrap-anywhere">{name}</strong>
        {sample && <span className="chat-message-label">SAMPLE</span>}
        {createdAt && <time dateTime={createdAt}>{chatTime.format(new Date(createdAt))}</time>}
      </div>
      <p className="chat-message-text wrap-anywhere whitespace-pre-wrap">{text}</p>
    </div>
  </>;
}

export function LiveChat({ chat, signedIn, login }: Pick<MatchState, "chat"> & { signedIn: boolean; login: () => void }) {
  const viewport = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  useLayoutEffect(() => {
    if (following.current && viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight;
  }, [chat]);
  return (
    <section className="panel chat-panel" aria-labelledby="chat-title">
      <div className="chat-heading"><h2 id="chat-title">Match chat</h2><span className="chat-heading-label">Fan discussion</span></div>
      <div className="chat-stream text-sm" ref={viewport} onScroll={event => {
        const element = event.currentTarget;
        following.current = element.scrollHeight - element.clientHeight - element.scrollTop < 48;
      }}>
        {chat.length === 0 ? (
          <div>
            <p className="px-4 py-3 leading-relaxed text-muted">
              New messages appear while you are connected. Earlier messages aren’t shown.
            </p>
            {matchId === "demo" && <div aria-label="Sample conversation">
              <p className="px-4 pt-1 text-xs font-semibold text-muted">Sample conversation · examples until live chat begins</p>
              {[
                { name: "Shivank", text: "What a shot! That flew to the boundary." },
                { name: "Aisha", text: "The next over could change everything!" },
                { name: "Rohan", text: "Anyone else watching the run rate?" }
              ].map(({ name, text }) => <div className="chat-message" key={name}>
                <ChatMessage name={name} text={text} sample />
              </div>)}
            </div>}
          </div>
        ) : (
          <ol className="chat-messages" aria-label="Messages, oldest first">
            {chat.map(({ id, name, text, createdAt }) => (
              <li key={id} className="chat-message">
                <ChatMessage name={name} text={text} createdAt={createdAt} />
              </li>
            ))}
          </ol>
        )}
      </div>
      {signedIn ? <ChatComposer /> : (
        <div className="chat-guest"><span>Join the conversation</span><button className="quiet" onClick={login}>Log in to send messages</button></div>
      )}
    </section>
  );
}

