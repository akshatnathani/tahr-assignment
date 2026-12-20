import { availability, bookingLabel, type EventInfo, type HistoryItem } from "@/lib/events";

export function EventRow({ item }: { item: EventInfo | HistoryItem }) {
  const date = new Date(item.startTime);
  const history = "eventId" in item;
  return (
    <a className="event-row" href={"/events/" + (history ? item.eventId : item.id)}>
      <time dateTime={item.startTime}>
        {date.toLocaleString(undefined, { month: "short" })}
        <span className="text-3xl font-bold tracking-tight">{date.getDate()}</span>
      </time>
      <span className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="min-w-0 wrap-anywhere">
          <strong>{item.title}</strong>
          <span className="mt-1 block text-sm text-muted-foreground">
            {date.toLocaleString(undefined, {
              weekday: "short",
              year: "numeric",
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}{" "}
            · {item.venue}
          </span>
          {history && item.scheduleChanged && (
            <span className="text-sm text-primary">Schedule changed</span>
          )}
        </span>
        <span className="badge shrink-0" data-state={item.status}>
          {history ? bookingLabel(item) : availability(item)}
        </span>
      </span>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <path d="m6 3 6 6-6 6" stroke="currentColor" strokeWidth="1.8" fill="none" />
      </svg>
    </a>
  );
}
