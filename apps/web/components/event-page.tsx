"use client";

import { useState } from "react";
import {
  api,
  ApiError,
  availability,
  bookingLabel,
  canWithdraw,
  currentEvent,
  dateLabel,
  type Dashboard,
  type EventInfo,
} from "@/lib/events";
import { useClock, useLive } from "@/lib/live";
import { signOut, useSession } from "@/lib/session";
import { Ticket } from "./art";
import { EventForm } from "./forms";
import { Button } from "./ui/button";

type Action = "Edit event" | "Cancel event" | "Cancel registration";

export function EventPage({ id, dashboard = false }: { id: string; dashboard?: boolean }) {
  const { user, status } = useSession();
  const [action, setAction] = useState<Action>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const now = useClock();
  const valid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
  const path = "events/" + id;
  const detail = useLive<EventInfo>(user && valid ? path : undefined, busy || action === "Edit event");
  const event = detail.data && currentEvent(detail.data, now);
  const owner = !!user && user.id === event?.organizerId;
  const board = useLive<Dashboard>(dashboard && owner ? path + "/dashboard" : undefined);
  const active = event && !["STARTED", "CANCELLED"].includes(event.status);
  const loadError =
    status === "failed"
      ? "Couldn’t check your session."
      : !valid
        ? "Invalid event link."
        : detail.error ||
          (dashboard && event && !owner ? "Only the organizer can view attendees." : board.error);

  function select(next?: Action) {
    setAction(next);
    setMessage("");
    setError("");
  }
  async function run(work: () => Promise<void>, success: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await work();
      detail.refresh();
      setAction(undefined);
      setMessage(success);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return signOut();
      setError(err instanceof ApiError ? err.message : "Couldn’t complete the request. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    const withdraw = action === "Cancel registration";
    if (!event || !active || (withdraw ? !canWithdraw(event, Date.now()) : !owner)) return;
    void run(
      () => api<void>(path + (withdraw ? "/registrations/me" : ""), "DELETE"),
      withdraw ? "Registration cancelled." : "Event cancelled.",
    );
  }

  return (
    <>
      <header className="border-b">
        <div className="wrap flex items-center gap-5 py-4">
          <a
            href="/"
            className="flex items-center gap-1 text-2xl font-black tracking-tight text-primary"
          >
            <Ticket />
            TAHR
          </a>
          <a className="text-sm font-semibold hover:text-primary" href="/">
            Explore
          </a>
          {user && (
            <Button className="ml-auto" variant="ghost" onClick={signOut}>
              Sign out
            </Button>
          )}
        </div>
      </header>
      <main className="mx-auto grid w-[92%] max-w-3xl gap-6 py-10 wrap-anywhere">
        <a
          className="w-fit text-sm font-semibold text-primary"
          href={dashboard && valid ? "/" + path : "/"}
        >
          ← {dashboard ? "Event details" : "All events"}
        </a>
        {loadError ? (
          <div role="alert" className="grid justify-items-start gap-4">
            <p>{loadError}</p>
            <Button variant="outline" onClick={() => window.location.reload()}>
              Try again
            </Button>
          </div>
        ) : !event || (dashboard && !board.data) ? (
          <p role="status">Loading event…</p>
        ) : (
          <>
            <div className="rounded-2xl bg-accent p-6 sm:p-9">
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{event.title}</h1>
              <p className="mt-3">
                {dateLabel(event.startTime)} · {event.venue}
              </p>
            </div>
            {dashboard && board.data ? (
              <>
                <h2>Attendees</h2>
                {(["confirmed", "waitlisted", "cancelled"] as const).map((group) => (
                  <section key={group}>
                    <h3 className="font-bold capitalize">
                      {group} ({board.data![group].length})
                    </h3>
                    {board.data![group].map((row) => (
                      <p className="border-b py-3 text-sm" key={row.id}>
                        {row.waitlistPosition && "#" + row.waitlistPosition + " · "}
                        {row.email}
                      </p>
                    ))}
                  </section>
                ))}
              </>
            ) : (
              <fieldset disabled={busy} className="grid min-w-0 gap-5 disabled:opacity-60">
                {action && active && (action !== "Cancel registration" || canWithdraw(event, now)) ? (
                  <>
                    <h2>{action}</h2>
                    {action === "Edit event" ? (
                      <EventForm
                        event={event}
                        run={(work, data) => void run(() => work(data), "Changes saved.")}
                      />
                    ) : (
                      <>
                        <p>
                          {action === "Cancel event"
                            ? "This cancels all registrations."
                            : "You’ll lose your place."}{" "}
                          This can’t be undone.
                        </p>
                        <Button variant="destructive" onClick={cancel}>
                          {action}
                        </Button>
                      </>
                    )}
                    <Button variant="outline" onClick={() => select()}>
                      Go back
                    </Button>
                  </>
                ) : (
                  <>
                    <span className="badge" data-state={event.status}>
                      {availability(event)}
                    </span>
                    <p className="whitespace-pre-wrap">{event.description}</p>
                    {active && (
                      <div className="text-sm text-muted-foreground">
                        <p>Registration closes {dateLabel(event.registrationDeadline)}</p>
                        <p>Cancel by {dateLabel(event.cancellationDeadline)}</p>
                      </div>
                    )}
                    {event.myRegistration ? (
                      <>
                        <strong>{bookingLabel(event.myRegistration)}</strong>
                        {event.myRegistration.scheduleChanged && (
                          <p>The start time has changed since you registered.</p>
                        )}
                        {active &&
                          (canWithdraw(event, now) ? (
                            <Button variant="outline" onClick={() => select("Cancel registration")}>
                              Cancel registration
                            </Button>
                          ) : (
                            <p>The cancellation window has closed.</p>
                          ))}
                      </>
                    ) : (
                      (event.status === "OPEN" || event.status === "WAITLIST_OPEN") && (
                        <Button
                          onClick={() =>
                            run(() => api<void>(path + "/registrations", "POST"), "Registration saved.")
                          }
                        >
                          {event.status === "OPEN" ? "Reserve seat" : "Join waitlist"}
                        </Button>
                      )
                    )}
                    {owner && (
                      <div className="flex flex-wrap items-center gap-4 border-t pt-5">
                        <a
                          className="text-sm font-semibold text-primary"
                          href={"/" + path + "/dashboard"}
                        >
                          View attendees
                        </a>
                        {active && (
                          <>
                            <Button variant="outline" onClick={() => select("Edit event")}>
                              Edit event
                            </Button>
                            <Button
                              variant="ghost"
                              className="text-destructive"
                              onClick={() => select("Cancel event")}
                            >
                              Cancel event
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </>
                )}
              </fieldset>
            )}
          </>
        )}
        {error && (
          <p className="text-destructive" role="alert">
            {error}
          </p>
        )}
        {message && <p role="status">{message}</p>}
      </main>
    </>
  );
}
