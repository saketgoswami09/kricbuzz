import { ChevronDown, MessageCircleQuestion } from "lucide-react";
import { matchPath } from "../../match/match";
import { useState } from "react";

const examples = [
  "What's the current score?", "What is the run rate?", "Who bowled the last ball?", "Who is the top scorer?"
];

export function AskMatch() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string }>();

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

  return (
    <div className="max-md:mx-3">
      <button id="ask-title" aria-expanded={open} aria-controls="match-questions"
        className="action w-full gap-2" onClick={event => {
          setOpen(!open);
          const button = event.currentTarget;
          if (!open) requestAnimationFrame(() => button.scrollIntoView?.({ block: "start" }));
        }}>
        <MessageCircleQuestion size={19} aria-hidden="true" />
        Ask the match
        <ChevronDown size={16} aria-hidden="true" className={open ? "rotate-180" : ""} />
      </button>
      <section id="match-questions" hidden={!open} className="panel mt-2" aria-labelledby="ask-title">
      <form className="space-y-3 p-4 text-sm" onSubmit={event => {
        event.preventDefault();
        void ask(draft);
      }}>
        <div className="grid gap-2 sm:grid-cols-2">
          <p className="font-semibold text-muted sm:col-span-2">Try a question</p>
          {examples.map(question => (
            <button key={question} type="button" disabled={pending} onClick={() => void ask(question)}
              className="block min-h-11 w-full text-left text-pitch rounded-lg border border-rule px-3 hover:bg-mint disabled:opacity-60">
              {question}
            </button>
          ))}
        </div>
        <label htmlFor="ask-question" className="block font-medium">Question about this innings</label>
        <textarea id="ask-question" rows={2} value={draft} readOnly={pending} onChange={event => {
          setDraft(event.target.value);
          setFeedback(undefined);
        }} className="field resize-y" />
        <button type="submit" disabled={pending}
          className="action">
          Ask
        </button>
        {pending && <p role="status" className="text-muted">Asking…</p>}
        {feedback && <p role={feedback.error ? "alert" : "status"}
          className={feedback.error ? "notice" : "rounded-md bg-mint p-3 wrap-anywhere text-ink"}>{feedback.text}</p>}
      </form>
      </section>
    </div>
  );
}
