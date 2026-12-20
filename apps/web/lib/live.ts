import { useEffect, useState } from "react";
import { api, ApiError } from "./events";
import { signOut } from "./session";

export function useLive<T>(path: string | undefined, paused = false) {
  const [snapshot, setSnapshot] = useState<{ path: string; data: T }>();
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const refresh = () => {
    setSnapshot(undefined);
    setRevision((value) => value + 1);
  };

  useEffect(() => {
    if (!path || paused) return;
    let stale = false;
    let loading = false;
    const load = async () => {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const data = await api<T>(path);
        if (!stale) {
          setSnapshot({ path, data });
          setError("");
        }
      } catch (err) {
        if (stale) return;
        if (err instanceof ApiError && err.status === 401) return signOut();
        setError(err instanceof ApiError ? err.message : "Couldn’t refresh. Check your connection.");
      } finally {
        loading = false;
      }
    };
    setError("");
    void load();
    const timer = window.setInterval(load, 15000);
    document.addEventListener("visibilitychange", load);
    window.addEventListener("focus", load);
    return () => {
      stale = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener("focus", load);
    };
  }, [path, paused, revision]);
  return { data: snapshot && snapshot.path === path ? snapshot.data : undefined, error, refresh };
}

export function useClock() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return now;
}
