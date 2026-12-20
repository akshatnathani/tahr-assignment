export type User = { id: string; email: string };
export type Booking = {
  id: string;
  status: "CONFIRMED" | "WAITLISTED" | "CANCELLED";
  waitlistPosition: number | null;
  scheduleChanged?: boolean;
};
export type Schedule = {
  title: string;
  venue: string;
  startTime: string;
  cancellationDeadline: string;
};
export type EventInfo = Schedule & {
  id: string;
  description: string;
  organizerId: string;
  registrationDeadline: string;
  capacity: number;
  seatsLeft: number;
  status: "OPEN" | "WAITLIST_OPEN" | "STARTED" | "CLOSED" | "CANCELLED";
  myRegistration?: Booking | null;
};
export type HistoryItem = Booking & Schedule & { eventId: string };
export type History = Record<"confirmed" | "waitlisted" | "pastOrCancelled", HistoryItem[]>;
export type Dashboard = Record<
  "confirmed" | "waitlisted" | "cancelled",
  (Booking & { email: string })[]
>;

export function availability(event: EventInfo) {
  return {
    OPEN: event.seatsLeft + (event.seatsLeft === 1 ? " seat left" : " seats left"),
    WAITLIST_OPEN: "Full – waitlist open",
    STARTED: "Past event",
    CLOSED: "Registration closed",
    CANCELLED: "Event cancelled",
  }[event.status];
}

export function bookingLabel(item: Booking) {
  return item.status === "WAITLISTED"
    ? "#" + item.waitlistPosition + " on the waitlist"
    : item.status === "CONFIRMED"
      ? "Confirmed"
      : "Cancelled";
}

export function dateLabel(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const token = sessionStorage.getItem("tahr-token");
  const response = await fetch("/api/" + path, {
    method,
    cache: "no-store",
    headers: {
      ...(token && { Authorization: "Bearer " + token }),
      ...(body !== undefined && { "Content-Type": "application/json" }),
    },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new ApiError(
      data?.message ?? "Couldn’t reach the events service. Please try again.",
      response.status,
    );
  }
  return data;
}

// Respect earlier server closures even when the browser clock is behind.
export function currentEvent(event: EventInfo, now: number): EventInfo {
  if (event.status === "CANCELLED" || event.status === "STARTED") return event;
  if (Date.parse(event.startTime) <= now) return { ...event, status: "STARTED" };
  if (Date.parse(event.registrationDeadline) <= now) return { ...event, status: "CLOSED" };
  return event;
}

export function canWithdraw(event: EventInfo, now: number) {
  return (
    !!event.myRegistration &&
    event.status !== "CANCELLED" &&
    event.status !== "STARTED" &&
    now <= Date.parse(event.cancellationDeadline)
  );
}
