import { ArrowUp, ArrowUpRight, MessageCircleQuestion, X } from "lucide-react";
import { createPortal } from "react-dom";
import { matchPath } from "../../match/match";
import { useEffect, useRef, useState } from "react";
import "./askMatch.css";

const examples = [
  "Who is the top scorer?", "What is the run rate?", "What's the current score?", "Who faced the last ball?"
];

export function AskMatch({ disabled = false }: { disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string }>();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  function closed() {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }

  async function ask(value: string) {
    if (pending) return;
    const question = value.trim();
    if (!question) return setFeedback({ error: true, text: "Enter a question." });
    if ([...question].length > 500) return setFeedback({ error: true, text: "Use 500 characters or fewer." });

    setDraft(question);
    setPending(true);
    setFeedback(undefined);
    try {
      const response = await fetch(matchPath + "/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question })
      });
      const result = response.ok ? await response.json().catch(() => null) : null;
      if (typeof result?.answer === "string" && result.answer.trim()) {
        setFeedback({ error: false, text: result.answer });
      } else {
        setFeedback({ error: true, text: response.status === 400
          ? "Check your question for unsupported characters."
          : "The server could not answer right now. Please try again." });
      }
    } catch {
      setFeedback({ error: true, text: "Check your connection and try again." });
    } finally {
      setPending(false);
    }
  }

  return <>
      <button ref={trigger} id="ask-title" type="button" aria-expanded={open}
        aria-haspopup="dialog" aria-controls="match-questions" disabled={disabled}
        className="ask-match-trigger" onClick={() => setOpen(true)}>
        <MessageCircleQuestion size={17} aria-hidden="true" />
        Ask match
      </button>
      {open && createPortal(
      <dialog ref={dialog} id="match-questions" className="ask-match-sheet"
        aria-labelledby="ask-sheet-title" aria-describedby="ask-sheet-subtitle" onClose={closed}>
        <span className="ask-sheet-handle" aria-hidden="true" />
        <header className="ask-sheet-header">
          <div>
            <h2 id="ask-sheet-title"><MessageCircleQuestion size={21} aria-hidden="true" />Ask match</h2>
            <p id="ask-sheet-subtitle">Your match companion</p>
          </div>
          <button type="button" className="ask-sheet-close" aria-label="Close Ask match" autoFocus
            onClick={() => dialog.current?.close()}><X size={20} aria-hidden="true" /></button>
        </header>
      <form className="ask-sheet-form" onSubmit={event => {
        event.preventDefault();
        void ask(draft);
      }}>
        <div className="ask-sheet-intro">
          <h3>Ask about this match</h3>
          <p>Get quick answers using the current match data.</p>
        </div>
        <div className="ask-sheet-examples" role="group" aria-label="Suggested match questions">
          {examples.map(question => (
            <button key={question} type="button" disabled={pending} onClick={() => void ask(question)}
              className="ask-sheet-example">
              <span>{question}</span><ArrowUpRight size={17} aria-hidden="true" />
            </button>
          ))}
        </div>
        <label htmlFor="ask-question" className="sr-only">Question about this innings</label>
        <div className="ask-sheet-compose">
        <textarea id="ask-question" rows={1} value={draft} readOnly={pending}
          placeholder="Ask your own question…" aria-describedby="ask-sheet-note" onChange={event => {
          setDraft(event.target.value);
          setFeedback(undefined);
        }} className="ask-sheet-input" />
        <button type="submit" disabled={pending} className="ask-sheet-submit"
          aria-label={pending ? "Asking the match" : "Ask question"}>
          <ArrowUp size={20} aria-hidden="true" />
        </button>
        </div>
        {pending && <p role="status" className="ask-sheet-status">Asking…</p>}
        {feedback && <div role={feedback.error ? "alert" : "status"}
          className="ask-sheet-response" data-error={feedback.error || undefined}>
          <h3>{feedback.error ? "Couldn’t get an answer" : "Match answer"}</h3>
          <p>{feedback.text}</p>
        </div>}
        <p id="ask-sheet-note" className="ask-sheet-note">Answers are based on the stored match data.</p>
      </form>
      </dialog>, document.body)}
  </>;
}
