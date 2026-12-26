import { Bell, BellRing } from "lucide-react";
import { useEffect, useState } from "react";
import { matchPath } from "../../match/match";

const route = matchPath + "/push";
const preference = "wicket-alerts:" + matchPath;

async function update(method: "POST" | "DELETE", sub: PushSubscription) {
  const response = await fetch(route, {
    method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub)
  });
  if (!response.ok) throw new Error("Subscription update failed");
}

export function WicketAlerts() {
  const supported = typeof navigator !== "undefined" && "serviceWorker" in navigator &&
    typeof PushManager !== "undefined" && typeof Notification !== "undefined";
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [key, setKey] = useState("");

  useEffect(() => {
    if (!supported) return;
    let active = true;
    async function load() {
      try {
        const optedIn = localStorage.getItem(preference) === "on";
        if (active) setEnabled(optedIn);
        const response = await fetch(route);
        if (!response.ok) return;
        const { publicKey } = await response.json();
        if (active) setKey(publicKey);
        if (optedIn) {
          const reg = await navigator.serviceWorker.getRegistration();
          const sub = await reg?.pushManager.getSubscription();
          if (active && (!sub || Notification.permission !== "granted")) {
            localStorage.removeItem(preference);
            setEnabled(false);
          }
        }
      } catch {
        // The scorecard remains usable when push or local storage is unavailable.
      } finally {
        if (active) setBusy(false);
      }
    }
    void load();
    const sync = (event: StorageEvent) => {
      if (event.key === preference) setEnabled(event.newValue === "on");
    };
    window.addEventListener("storage", sync);
    return () => { active = false; window.removeEventListener("storage", sync); };
  }, [supported]);

  async function toggle() {
    setBusy(true);
    setMessage("");
    try {
      if (!key) {
        setMessage("Wicket alerts are unavailable right now. Reload to retry.");
        return;
      }
      if (enabled) {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager.getSubscription();
        // A browser subscription may still be used for another match.
        if (sub) await update("DELETE", sub);
        localStorage.removeItem(preference);
        setEnabled(false);
        return;
      }
      if (await Notification.requestPermission() !== "granted") {
        setMessage("Allow notifications in your browser settings to get wicket alerts.");
        return;
      }
      await navigator.serviceWorker.register("/wickets.js");
      const { pushManager } = await navigator.serviceWorker.ready;
      const sub = await pushManager.getSubscription() ?? await pushManager.subscribe({
        userVisibleOnly: true, applicationServerKey: key
      });
      await update("POST", sub);
      localStorage.setItem(preference, "on");
      setEnabled(true);
    } catch {
      setMessage("Couldn’t change wicket alerts. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!supported) return null;
  const Icon = enabled ? BellRing : Bell;
  return <>
    <button type="button" disabled={busy} onClick={toggle} aria-pressed={enabled}
      aria-label="Wicket alerts" title={enabled ? "Stop alerts for this match" : "Notify me when a wicket falls"}
      className="flex min-h-11 items-center gap-1.5 rounded-full px-2 font-semibold hover:bg-white/10 aria-pressed:text-lime disabled:opacity-60">
      <Icon size={16} aria-hidden="true" />{enabled ? "Alerts on" : "Wicket alerts"}
    </button>
    {message && <span className="order-last basis-full text-sm" role="status">{message}</span>}
  </>;
}
