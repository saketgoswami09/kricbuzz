import type { users } from "../../../../server/src/schema";

type Credentials = { email: string; password: string; name?: string };
type AuthResponse = {
  token: string;
  user: Pick<typeof users.$inferSelect, "id" | "name" | "email" | "role">;
};

const key = "krikbuzz.token";
export const expiredEvent = "krikbuzz:session-expired";

export function sessionToken() {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function logout() {
  if (sessionToken()) sessionStorage.removeItem(key);
}

export async function authenticate(action: "signup" | "login", credentials: Credentials, signal: AbortSignal) {
  const response = await fetch("/api/auth/" + action, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(credentials)
  });
  const result = await response.json();
  signal.throwIfAborted();
  if (!response.ok) {
    logout();
    return { error: response.status < 500 && typeof result?.error === "string" && result.error
      ? result.error : "Could not sign in. Please try again." };
  }
  const { token, user }: AuthResponse = result;
  if (typeof token !== "string" || !token.trim() || typeof user?.name !== "string" || !user.name.trim()) {
    throw new Error("Invalid authentication response");
  }
  try {
    sessionStorage.setItem(key, token);
  } catch {
    return { error: "Enable session storage in your browser and try again." };
  }
  return { name: user.name };
}

type ProtectedPath = `/api/matches/${string}/${"predictions" | "chat" | "simulate"}`;

export async function authenticatedPost(path: ProtectedPath, body: object) {
  const token = sessionToken();
  if (!token) throw new Error("Please log in first.");
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(body)
  });
  if (response.status === 401 && sessionToken() === token) {
    logout();
    window.dispatchEvent(new Event(expiredEvent));
  }
  return response;
}
