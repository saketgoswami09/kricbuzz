import { ChatComposer } from "./ChatComposer";
import "./chat.css";
import type { MatchState } from "../../match/followDemo";
import { matchId } from "../../match/match";
import { useLayoutEffect, useRef } from "react";

const chatTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

export function LiveChat({ chat, signedIn, login }: Pick<MatchState, "chat"> & { signedIn: boolean; login: () => void }) {
  const viewport = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  useLayoutEffect(() => {
    if (following.current && viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight;
  }, [chat]);
  return (
    <section className="panel chat-panel" aria-labelledby="chat-title">
      <div className="chat-heading"><h2 id="chat-title">Live chat</h2><span className="chat-heading-label">Fan conversation</span></div>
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
                <span className="chat-message-label">SAMPLE</span>
                <strong className="chat-message-name">{name}</strong>
                <p className="chat-message-text">{text}</p>
              </div>)}
            </div>}
          </div>
        ) : (
          <ol className="chat-messages" aria-label="Messages, oldest first">
            {chat.map(({ id, name, text, createdAt }) => (
              <li key={id} className="chat-message">
                <div className="chat-message-meta">
                  <time dateTime={createdAt}>
                    {chatTime.format(new Date(createdAt))}
                  </time>
                  <span className="chat-message-label">FAN</span>
                </div>
                <strong className="chat-message-name wrap-anywhere">{name}</strong>
                <p className="chat-message-text wrap-anywhere whitespace-pre-wrap">{text}</p>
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

