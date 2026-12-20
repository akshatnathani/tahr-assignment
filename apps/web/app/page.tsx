"use client";

import { useEffect, useRef, useState } from "react";
import { Concert, Ticket } from "@/components/art";
import { EventForm } from "@/components/forms";
import { EventRow } from "@/components/rows";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, currentEvent, type EventInfo, type History, type User } from "@/lib/events";
import { useSession, signOut } from "@/lib/session";
import { useLive, useClock } from "@/lib/live";

type View = "Explore" | "My registrations" | "Hosting";

export default function Home() {
  const { user, status } = useSession();
  const failed = status === "failed";

  if (!user)
    return (
      <main className="grid min-h-svh place-content-center gap-4 text-center" role="status">
        {failed ? (
          <>
            <p>Couldn’t check your session.</p>
            <Button onClick={() => window.location.reload()}>Try again</Button>
          </>
        ) : (
          "Checking your session…"
        )}
      </main>
    );

  return <EventsHome user={user} />;
}

function EventsHome({ user }: { user: User }) {
  const [view, setView] = useState<View>("Explore");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [panel, setPanel] = useState<"Create event">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const now = useClock();
  const mine = view === "My registrations";
  const {
    data,
    error: loadError,
    refresh,
  } = useLive<History | EventInfo[]>(mine ? "me/registrations" : "events");
  const loading = !data && !loadError;
  const events = Array.isArray(data) ? data.map((item) => currentEvent(item, now)) : [];
  const history = data && !Array.isArray(data) ? data : undefined;

  useEffect(() => {
    if (panel) {
      dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
    } else dialog.current?.close();
  }, [panel]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        signOut();
        return;
      }
      setError(
        err instanceof ApiError ? err.message : "Couldn’t complete the request. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  function show(next?: "Create event") {
    setError("");
    setPanel(next);
  }
  useEffect(() => {
    const next = new URLSearchParams(window.location.search).get("next");
    if (!next) return;
    window.history.replaceState(null, "", "/");
    if (next === "Hosting" || next === "My registrations") setView(next);
    else if (next === "Create event") show(next);
    else if (/^[a-f0-9-]{36}$/i.test(next)) window.location.replace("/events/" + next);
  }, [user]);

  function navigate(next: View) {
    setQuery("");
    setFilter("");
    setView(next);
    setError("");
    refresh();
  }
  const formRun = (action: (data: FormData) => Promise<void>, data: FormData) => run(() => action(data));
  const visible = events.filter(
    (e) =>
      (view === "Hosting" ? e.organizerId === user.id : !["CANCELLED", "STARTED"].includes(e.status)) &&
      (!filter || e.status === filter) &&
      (e.title + " " + e.venue).toLowerCase().includes(query.trim().toLowerCase()),
  );

  const issue = error && (
    <p className="my-3 text-sm text-destructive" role="alert">
      {error}
    </p>
  );

  return (
    <>
      <header className="border-b">
        <div className="wrap flex flex-wrap items-center gap-2 py-4 md:gap-5">
          <button
            onClick={() => navigate("Explore")}
            className="flex items-center gap-1.5 text-2xl font-black tracking-tight text-primary"
          >
            <Ticket />
            TAHR
          </button>
          <nav className="order-last flex w-full gap-4 overflow-auto md:order-none md:w-auto md:gap-6">
            {(["Explore", "My registrations", "Hosting"] as const).map((v) => (
              <button
                key={v}
                className="shrink-0 py-2 text-sm font-semibold text-muted-foreground aria-current:text-primary"
                aria-current={v === view ? "page" : undefined}
                onClick={() => navigate(v)}
              >
                {v}
              </button>
            ))}
          </nav>
          <Button variant="ghost" className="ml-auto max-sm:px-2" title={user.email} onClick={signOut}>
            Sign out
          </Button>
          <Button className="max-sm:px-2" onClick={() => show("Create event")}>
            <span className="max-sm:hidden" aria-hidden="true">
              ＋
            </span>
            Create event
          </Button>
        </div>
      </header>
      <main className="wrap py-7 sm:py-10">
        {view === "Explore" ? (
          <section className="hero">
            <Concert />
            <div className="relative">
              <h1>Explore events</h1>
              <p className="mt-3 text-sm text-[#514678] sm:text-base">
                Reserve a seat or join the waitlist.
              </p>
            </div>
          </section>
        ) : (
          <h1 className="text-4xl font-bold tracking-tight">{view}</h1>
        )}
        {!panel && issue}
        <fieldset disabled={busy} className="min-w-0">
          {view !== "My registrations" && (
            <div className="mt-9 mb-5 flex flex-wrap items-center gap-3">
              <h2 className="mr-auto max-sm:w-full">
                {view === "Explore" ? "Upcoming events" : "Your events"}
              </h2>
              <div className="relative min-w-0 flex-1 sm:max-w-72">
                <svg
                  className="absolute top-2.5 left-3 text-muted-foreground"
                  width="16"
                  height="16"
                  viewBox="0 0 20 20"
                  stroke="currentColor"
                  strokeWidth="2"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle cx="8" cy="8" r="6" />
                  <path d="m13 13 6 6" />
                </svg>
                <Input
                  type="search"
                  aria-label="Search by event or venue"
                  placeholder="Search events or venues"
                  className="pl-9"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <select
                aria-label="Availability"
                className="h-9 rounded-md border border-input px-2 text-sm shadow-xs"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">All availability</option>
                <option value="OPEN">Seats available</option>
                <option value="WAITLIST_OPEN">Waitlist open</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>
          )}
          {loading ? (
            <Skeleton className="mt-4 h-28" role="status" aria-label="Loading events" />
          ) : loadError ? (
            <div className="space-y-3 py-10 text-center" role="alert">
              <p>{loadError}</p>
              <Button variant="outline" onClick={refresh}>
                Try again
              </Button>
            </div>
          ) : view === "My registrations" ? (
            history &&
            (["confirmed", "waitlisted", "pastOrCancelled"] as const).map((group) => (
              <section key={group} className="mt-8 grid gap-3">
                <h2>
                  {
                    {
                      confirmed: "Confirmed",
                      waitlisted: "Waitlisted",
                      pastOrCancelled: "Past or cancelled",
                    }[group]
                  }
                </h2>
                {history[group].map((item) => (
                  <EventRow key={item.id} item={item} />
                ))}
                {!history[group].length && (
                  <p className="text-muted-foreground">No registrations here yet.</p>
                )}
              </section>
            ))
          ) : (
            <div className="grid gap-3">
              {visible.map((item) => (
                <EventRow key={item.id} item={item} />
              ))}
              {!visible.length && (
                <div className="grid justify-items-center gap-4 rounded-xl border border-dashed py-12">
                  {filter || query ? (
                    <>
                      <p>No matching events</p>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setQuery("");
                          setFilter("");
                        }}
                      >
                        Clear filters
                      </Button>
                    </>
                  ) : (
                    <>
                      <p>
                        {view === "Hosting"
                          ? "You haven’t created any events yet."
                          : "No upcoming events yet."}
                      </p>
                      <Button variant="outline" onClick={() => show("Create event")}>
                        Create an event
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </fieldset>
      </main>
      <dialog
        ref={dialog}
        aria-labelledby="panel-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) show();
        }}
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 id="panel-title" className="wrap-anywhere">
            {panel}
          </h2>
          <Button disabled={busy} variant="ghost" aria-label="Close" onClick={() => show()}>
            ✕
          </Button>
        </div>
        <fieldset disabled={busy} className="grid min-w-0 gap-4 wrap-anywhere disabled:opacity-60">
          {panel && (
            <EventForm
              run={formRun}
              done={async (saved) => {
                window.location.assign("/events/" + saved.id);
              }}
            />
          )}
        </fieldset>
        {panel && issue}
      </dialog>
    </>
  );
}
