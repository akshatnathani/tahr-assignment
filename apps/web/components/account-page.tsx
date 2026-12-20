"use client";

import { useEffect, useState, type FormEvent } from "react";
import { destination, readChallenge, useSession, type Challenge } from "@/lib/session";
import { Concert, Ticket } from "./art";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { api, ApiError } from "@/lib/events";

export function AccountPage({ mode, next }: { mode: "login" | "signup" | "otp"; next?: string }) {
  const signup = mode === "signup";
  const verifying = mode === "otp";
  const { status } = useSession(true, next);
  const [pending, setPending] = useState<Challenge>();
  const [seconds, setSeconds] = useState(0);
  const [notice, setNotice] = useState("");
  const [email, setEmail] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const query = next ? "?next=" + encodeURIComponent(next) : "";

  useEffect(() => {
    if (!verifying || status !== "ready") return;
    const data = readChallenge();
    if (!data) return window.location.replace("/login" + query);
    setPending(data);
    setSeconds(Math.ceil((data.expiresAt - Date.now()) / 1000));
  }, [verifying, query, status]);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((pending.expiresAt - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) {
        window.clearInterval(timer);
        readChallenge();
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [pending]);

  if (status === "failed")
    return (
      <main className="p-8">
        Couldn’t check your session. <Button onClick={() => window.location.reload()}>Try again</Button>
      </main>
    );
  if (status !== "ready" || (verifying && !pending))
    return (
      <main role="status" className="p-8">
        Checking your session…
      </main>
    );

  async function requestCode(resend: boolean, password?: FormDataEntryValue | null) {
    const result = await api<{ challengeId: string; expiresInSeconds: number }>(
      "auth/" + (resend ? "resend-otp" : mode),
      "POST",
      resend ? { challengeId: pending?.challengeId } : { email, password },
    );
    const updated: Challenge = {
      challengeId: result.challengeId,
      email: pending?.email ?? email,
      mode: pending?.mode ?? (signup ? "signup" : "login"),
      expiresAt: Date.now() + result.expiresInSeconds * 1000,
    };
    sessionStorage.setItem("tahr-challenge", JSON.stringify(updated));
    if (!resend) return window.location.replace("/otp" + query);
    setPending(updated);
    setSeconds(result.expiresInSeconds);
    setNotice("A new code is in the API terminal.");
  }

  async function resend() {
    if (busy || !seconds) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestCode(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 410) {
        sessionStorage.removeItem("tahr-challenge");
        setPending((current) => current && { ...current, expiresAt: 0 });
        setSeconds(0);
      }
      setError(err instanceof ApiError ? err.message : "Couldn’t request a new code. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || (verifying && !seconds)) return;
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setNotice("");
    setError("");
    try {
      if (!verifying) {
        await requestCode(false, data.get("password"));
      } else {
        const session = await api<{ accessToken: string }>("auth/verify-otp", "POST", {
          challengeId: pending?.challengeId,
          otp: data.get("otp"),
        });
        sessionStorage.setItem("tahr-token", session.accessToken);
        sessionStorage.removeItem("tahr-challenge");
        window.location.replace(destination(next));
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn’t connect. Check your connection and try again.",
      );
      setBusy(false);
    }
  }

  return (
    <main className="account">
      <aside className="poster" aria-hidden="true">
        <div className="poster-art">
          <p>
            See you
            <br />
            there.
          </p>
          <Concert />
        </div>
        <div className="stub">
          <span className="flex items-center gap-2 font-black text-xl">
            <Ticket />
            TAHR
          </span>
          <div className="barcode" />
        </div>
      </aside>
      <section className="flex min-w-0 flex-col px-6 py-7 sm:px-12 lg:px-[10%]">
        <header className="flex items-center justify-between">
          <a
            href={"/login" + query}
            className="flex items-center gap-1 text-2xl font-black tracking-tight text-primary"
          >
            <Ticket />
            TAHR
          </a>
        </header>
        <div className="mx-auto my-auto w-full max-w-[390px] py-14">
          <h1 className="text-4xl font-bold tracking-[-.045em] sm:text-[42px]">
            {verifying ? "Enter your code" : signup ? "Create an account" : "Welcome back"}
          </h1>
          <p className="mt-3 mb-8 text-[15px] leading-relaxed text-muted-foreground wrap-anywhere">
            {verifying ? (
              <>
                Find the six-digit code for <strong>{pending?.email}</strong> in the API terminal. It
                expires in five minutes.
              </>
            ) : signup ? (
              "Join the waitlist, book seats, or host your own event."
            ) : (
              "Sign in to manage your bookings and events."
            )}
          </p>
          <form method="post" onSubmit={submit} className="gap-5" aria-busy={busy}>
            {verifying ? (
              <label key={pending?.challengeId}>
                Verification code
                <Input
                  autoFocus
                  name="otp"
                  disabled={!seconds || busy}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="000000"
                  className="text-center tracking-[.5em]"
                  required
                />
              </label>
            ) : (
              <>
                <label>
                  Email address
                  <Input
                    type="email"
                    name="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    maxLength={254}
                    readOnly={busy}
                    required
                  />
                </label>
                <div>
                  <label htmlFor="password">Password</label>
                  <div className="relative mt-1.5">
                    <Input
                      id="password"
                      type={visible ? "text" : "password"}
                      name="password"
                      placeholder={signup ? "At least 8 characters" : "Enter your password"}
                      minLength={8}
                      maxLength={128}
                      autoComplete={signup ? "new-password" : "current-password"}
                      className="pr-16"
                      readOnly={busy}
                      required
                    />
                    <button
                      type="button"
                      className="absolute inset-y-0 right-3 text-sm font-semibold text-primary"
                      aria-controls="password"
                      onClick={() => setVisible(!visible)}
                    >
                      {visible ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>
              </>
            )}
            {verifying &&
              (seconds ? (
                <div className="flex items-center justify-between text-sm">
                  <span role="timer">
                    Expires in {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    className="font-semibold text-primary"
                    onClick={resend}
                  >
                    Resend code
                  </button>
                </div>
              ) : (
                <p role="alert">Code expired. Start over to get a new one.</p>
              ))}
            {notice && seconds > 0 && <p role="status">{notice}</p>}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button disabled={busy || (verifying && !seconds)} type="submit" className="mt-1">
              {busy ? "Please wait…" : verifying ? "Verify code" : signup ? "Create account" : "Sign in"}
            </Button>
          </form>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            {verifying ? (
              <button
                disabled={busy}
                className="font-semibold text-primary"
                onClick={() => {
                  sessionStorage.removeItem("tahr-challenge");
                  window.location.replace((pending?.mode === "signup" ? "/signup" : "/login") + query);
                }}
              >
                Start over
              </button>
            ) : (
              <>
                {signup ? "Already have an account?" : "New to TAHR?"}{" "}
                <a
                  href={(signup ? "/login" : "/signup") + query}
                  className="font-semibold text-primary hover:underline"
                >
                  {signup ? "Sign in" : "Create an account"}
                </a>
              </>
            )}
          </p>
        </div>
      </section>
    </main>
  );
}
