import { useEffect, useState } from "react";
import { api, ApiError, type User } from "./events";

export type Challenge = {
  challengeId: string;
  email: string;
  mode: "signup" | "login";
  expiresAt: number;
};

export function readChallenge(): Challenge | undefined {
  try {
    const data = JSON.parse(sessionStorage.getItem("tahr-challenge") ?? "null");
    if (
      typeof data?.challengeId === "string" &&
      data.challengeId &&
      typeof data.email === "string" &&
      (data.mode === "login" || data.mode === "signup") &&
      Number.isFinite(data.expiresAt) &&
      data.expiresAt > Date.now()
    )
      return data;
  } catch {
    // A corrupt or obsolete challenge cannot be verified.
  }
  sessionStorage.removeItem("tahr-challenge");
}

export function destination(next?: string) {
  if (next && /^\/events\/[a-f0-9-]{36}(\/dashboard)?$/i.test(next)) return next;
  return next ? "/?next=" + encodeURIComponent(next) : "/";
}

export function signOut() {
  sessionStorage.removeItem("tahr-token");
  sessionStorage.removeItem("tahr-challenge");
  window.location.replace("/login");
}

export function useSession(guestPage = false, next?: string) {
  const [user, setUser] = useState<User>();
  const [status, setStatus] = useState<"checking" | "ready" | "failed">("checking");
  useEffect(() => {
    let stale = false;
    async function check() {
      if (sessionStorage.getItem("tahr-token")) {
        try {
          const current = await api<User>("auth/me");
          if (stale) return;
          if (guestPage) return window.location.replace(destination(next));
          setUser(current);
          setStatus("ready");
          return;
        } catch (error) {
          if (stale) return;
          if (!(error instanceof ApiError && error.status === 401)) {
            setStatus("failed");
            return;
          }
          sessionStorage.removeItem("tahr-token");
        }
      }
      if (guestPage) return setStatus("ready");
      const query =
        window.location.pathname === "/"
          ? window.location.search
          : "?next=" + encodeURIComponent(window.location.pathname);
      window.location.replace((readChallenge() ? "/otp" : "/login") + query);
    }
    void check();
    function restored(e: PageTransitionEvent) {
      if (e.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", restored);
    return () => {
      stale = true;
      window.removeEventListener("pageshow", restored);
    };
  }, [guestPage, next]);
  return { user, status };
}
