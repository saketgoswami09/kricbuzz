import { useEffect, useRef, useState, type FormEvent } from "react";
import { authenticate, expiredEvent, logout } from "./auth";

type Action = "signup" | "login";
const field = "mt-1 block w-full rounded-lg border border-slate-500 bg-slate-950 px-3 py-2 text-base";
const button = "min-h-11 rounded-lg px-4 font-semibold hover:bg-white/10 disabled:opacity-60";

function AuthForm({ action, onSuccess, onCancel }: {
  action: Action;
  onSuccess: (name: string) => void;
  onCancel: () => void;
}) {
  const signup = action === "signup";
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email")).trim();
    const password = String(data.get("password"));
    if (signup && !name) return setError("Enter your name.");
    if (!email.split("@")[1]?.includes(".")) return setError("Enter a valid email address.");
    if (!password.trim()) return setError("Enter your password.");
    if (signup && password.length < 8) return setError("Use at least 8 characters for your password.");

    setError("");
    setPending(true);
    request.current = new AbortController();
    const { signal } = request.current;
    try {
      const result = await authenticate(action, { email, password, ...(signup && { name }) }, signal);
      if (result.name) return onSuccess(result.name);
      setError(result.error);
    } catch {
      if (signal.aborted) return;
      setError("Could not sign in. Check your connection and try again.");
    }
    form.querySelector<HTMLInputElement>('input[name="password"]')!.value = "";
    setPending(false);
  }

  return (
    <form id="auth-form" aria-labelledby="auth-title" className="panel mx-auto max-w-md p-5"
      onSubmit={submit}>
      <h2 id="auth-title" className="text-lg font-semibold">{signup ? "Create an account" : "Log in"}</h2>
      <fieldset disabled={pending} className="mt-4 space-y-3">
        {signup && (
          <label className="block">
            Name
            <input className={field} name="name" autoComplete="name" maxLength={100} required autoFocus />
          </label>
        )}
        <label className="block">
          Email
          <input className={field} name="email" type="email" autoComplete="username"
            maxLength={254} required autoFocus={!signup} />
        </label>
        <label className="block">
          Password
          <input className={field} name="password" type="password" required maxLength={256}
            autoComplete={signup ? "new-password" : "current-password"}
            aria-describedby={signup ? "password-hint" : undefined} />
          {signup && <span id="password-hint" className="text-slate-300">At least 8 characters</span>}
        </label>
        {error && <p role="alert" className="text-rose-300">{error}</p>}
      </fieldset>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={button + " bg-indigo-600 hover:bg-indigo-500"}>
          {signup ? "Sign up" : "Log in"}
        </button>
        <button type="button" className={button} onClick={onCancel}>Cancel</button>
      </div>
      <p role="status" className="text-indigo-200">
        {pending && (signup ? "Creating account…" : "Logging in…")}
      </p>
    </form>
  );
}

export function Account({ user, setUser }: { user: string | null; setUser: (user: string | null) => void }) {
  const [action, setAction] = useState<Action | null>(null);
  const [expired, setExpired] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  useEffect(() => {
    if (restoreFocus.current) {
      trigger.current?.focus();
      restoreFocus.current = false;
    }
  }, [user, action]);

  useEffect(() => {
    function expire() {
      setUser(null);
      setExpired(true);
    }
    window.addEventListener(expiredEvent, expire);
    return () => window.removeEventListener(expiredEvent, expire);
  }, [setUser]);

  function close() {
    restoreFocus.current = true;
    setAction(null);
  }

  return (
    <section aria-label="Account" className="mb-3 text-sm">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p role="status" className="min-w-0 wrap-anywhere text-slate-200">
          {user !== null && (user ? "Signed in as " + user : "Signed in")}
        </p>
        {user !== null ? (
          <button ref={trigger} className={button + " shrink-0 text-indigo-200"} onClick={() => {
            logout();
            restoreFocus.current = true;
            setUser(null);
          }}>Log out</button>
        ) : (
          <>
            {expired && <p role="alert" className="text-amber-200">Session expired. Please log in again.</p>}
            <button ref={action === "signup" ? null : trigger} className={button + " text-indigo-200"} aria-expanded={action === "login"}
              onClick={() => { setExpired(false); setAction(action === "login" ? null : "login"); }}>Log in</button>
            <button ref={action === "signup" ? trigger : null} className={button + " border border-indigo-300/40"} aria-expanded={action === "signup"}
              onClick={() => { setExpired(false); setAction(action === "signup" ? null : "signup"); }}>Sign up</button>
          </>
        )}
      </div>
      {action && <AuthForm key={action} action={action} onCancel={close} onSuccess={name => {
        setUser(name);
        close();
      }} />}
    </section>
  );
}
