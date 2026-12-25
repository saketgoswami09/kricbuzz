import { matchPath } from "../../match/match";
import { useState, type FormEvent } from "react";
import { authenticatedPost } from "../account/auth";

const errors: Record<number, string> = {
  400: "Enter a message of 1 to 500 characters.",
  403: "Only a fan account can send chat messages.",
  422: "Message rejected. Edit the wording and try again.",
  429: "Slow down. You can send five messages every ten seconds. Try again shortly.",
  503: "Chat is temporarily unavailable. Please try again later."
};

export function ChatComposer() {
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string }>();
  const text = draft.trim();
  const remaining = 500 - [...text].length;
  const invalid = /[\0\uD800-\uDFFF]/u.test(text);
  const canSend = !pending && text.length > 0 && remaining >= 0 && !invalid;

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!canSend) return;
    setPending(true);
    setFeedback(undefined);
    try {
      const response = await authenticatedPost(`${matchPath}/chat`, { text });
      if (response.status === 201) {
        setDraft("");
        setFeedback({ error: false, text: "Message sent." });
      } else if (response.status !== 401) {
        setFeedback({ error: true, text: errors[response.status] ?? "Could not send your message. Please try again." });
      }
    } catch {
      setFeedback({ error: true, text: "Could not confirm delivery. Check your connection." });
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="space-y-2 border-b border-rule p-4" onSubmit={send}>
      <label htmlFor="chat-text" className="block font-medium">Message</label>
      <textarea id="chat-text" rows={3} value={draft} readOnly={pending} aria-invalid={invalid || remaining < 0}
        aria-describedby="chat-count" onChange={event => {
          setDraft(event.target.value);
          setFeedback(undefined);
        }}
        className="field resize-y" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id="chat-count" className={remaining < 0 ? "text-danger" : "text-muted"}>
          {Math.abs(remaining)} {Math.abs(remaining) === 1 ? "character" : "characters"} {remaining < 0 ? "over" : "remaining"}
        </span>
        <button type="submit" disabled={!canSend}
          className="action">
          {pending ? "Sending…" : "Send"}
        </button>
      </div>
      {invalid && <p role="alert" className="text-danger">Unsupported character. Please revise your message.</p>}
      {feedback && (
        <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "notice" : "text-pitch"}>
          {feedback.text}
        </p>
      )}
    </form>
  );
}
