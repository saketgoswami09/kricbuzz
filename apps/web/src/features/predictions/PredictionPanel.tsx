import { matchPath } from "../../match/match";
import { useState, type FormEvent } from "react";
import type { predictions } from "../../../../server/src/schema";
import { t20 } from "../../../../server/src/simulator";
import { authenticatedPost } from "../account/auth";
import type { currentInnings } from "../../match/match";
import { inningsLabel } from "../../match/presentation";

type Bucket = typeof predictions.$inferSelect.bucket;
const buckets: Bucket[] = ["0-5", "6-10", "11+"];
type Target = { innings: number; over: number };
type Feedback = { target: string; label: string; status: "pending" | "saved" | "locked" | "error"; message: string };

async function predict(target: Target, bucket: Bucket): Promise<Pick<Feedback, "status" | "message">> {
  const response = await authenticatedPost(`${matchPath}/predictions`, { ...target, bucket });
  if (response.status === 201) return { status: "saved", message: `Prediction saved · ${bucket} runs` };
  const { error } = await response.json();
  const message = typeof error === "string" && error ? error : "Could not confirm your prediction. Please try again.";
  if (response.status === 409) return { status: "locked", message };
  return { status: "error", message };
}

function Choices({ live, pending, onSubmit, onChoose }: {
  live: boolean;
  pending: boolean;
  onSubmit: (bucket: Bucket) => void;
  onChoose: () => void;
}) {
  const [bucket, setBucket] = useState<Bucket>();
  function submit(event: FormEvent) {
    event.preventDefault();
    if (live && !pending && bucket) onSubmit(bucket);
  }

  return (
    <form onSubmit={submit} className="mt-3 flex flex-col gap-3">
      <fieldset disabled={pending || !live} className="grid min-w-0 grow grid-cols-3 gap-2">
        <legend className="sr-only">Total runs including extras</legend>
        {buckets.map(value => (
          <label key={value} className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg
            border border-line font-semibold text-ink transition-colors hover:bg-mint
            has-checked:border-pitch has-checked:bg-mint has-disabled:cursor-not-allowed
            has-disabled:opacity-60 has-focus-visible:outline-2 has-focus-visible:outline-offset-2
            has-focus-visible:outline-focus motion-reduce:transition-none">
            <input type="radio" name="bucket" value={value} checked={bucket === value} className="size-4 accent-pitch"
              onChange={() => { setBucket(value); onChoose(); }} />
            {value}
          </label>
        ))}
      </fieldset>
      <button type="submit" disabled={!bucket || pending || !live}
        className="action">
        {pending ? "Submitting…" : "Submit prediction"}
      </button>
    </form>
  );
}

function FanPrediction({ target, live }: { target: Target; live: boolean }) {
  const [feedback, setFeedback] = useState<Feedback>();
  const identity = `${target.innings}:${target.over}`;
  const label = `${inningsLabel(target.innings)} · Over ${target.over + 1}`;
  const pending = feedback?.status === "pending";
  const finalOverStarted = target.over >= t20.overs;
  const closed = feedback?.target === identity && (feedback.status === "saved" || feedback.status === "locked");

  async function submit(bucket: Bucket) {
    setFeedback({ target: identity, label, status: "pending", message: "Submitting prediction…" });
    try {
      const result = await predict(target, bucket);
      setFeedback({ target: identity, label, ...result });
    } catch {
      setFeedback({ target: identity, label, status: "error", message: "Could not confirm your prediction. Please try again." });
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="prediction-title" className="font-semibold">Predict total runs</h2>
        {!finalOverStarted && <span aria-live="polite" className="text-sm font-medium text-pitch">{label}</span>}
      </div>
      {finalOverStarted ? (
        <p className="mt-2 text-muted">Wait for the next innings to predict again.</p>
      ) : (
        <>
          {!closed && <Choices key={identity} live={live} pending={pending} onSubmit={submit}
            onChoose={() => setFeedback(undefined)} />}
          {!live && !closed && <p className="mt-2 text-sm text-warning">Waiting for live updates to resume.</p>}
        </>
      )}
      {feedback && (!pending || feedback.target !== identity) && (
        <p role={feedback.status === "error" || feedback.status === "locked" ? "alert" : "status"}
          className={feedback.status === "saved" ? "mt-2 text-pitch" : "mt-2 text-warning"}>
          {feedback.target !== identity && feedback.label + " · "}{feedback.message}
        </p>
      )}
    </>
  );
}

export function PredictionPanel({ current, signedIn, live, login }: {
  login: () => void;
  current: ReturnType<typeof currentInnings>;
  signedIn: boolean;
  live: boolean;
}) {
  // A wide or no-ball starts the over even when the legal count is still zero.
  const over = Math.floor(current.score.legalBalls / 6) + Number(current.over.length > 0);
  return (
    <section aria-labelledby="prediction-title" className="p-4">
      {signedIn ? <FanPrediction target={{ innings: current.innings, over }} live={live} /> : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="prediction-title">Predict the next over</h2>
            <p className="text-sm text-muted">Pick the total runs</p>
          </div>
          <button className="action" onClick={login}>Log in</button>
        </div>
      )}
    </section>
  );
}
