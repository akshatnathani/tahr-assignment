import { type FormEvent } from "react";
import { api, type EventInfo } from "@/lib/events";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
type Run = (action: (data: FormData) => Promise<void>, data: FormData) => void;

function local(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 23);
}

export function EventForm({
  event,
  done,
  run,
}: {
  run: Run;
  event?: EventInfo;
  done?: (event: EventInfo) => Promise<void>;
}) {
  return (
    <form
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        run(async (data) => {
          const body = {
            title: data.get("title"),
            venue: data.get("venue"),
            description: data.get("description"),
            capacity: Number(data.get("capacity")),
            startTime: new Date(String(data.get("startTime"))).toISOString(),
            registrationDeadline: new Date(String(data.get("registrationDeadline"))).toISOString(),
            ...(!event && { registerOrganizer: data.has("reserve") }),
          };
          const saved = await api<EventInfo>(
            event ? "events/" + event.id : "events",
            event ? "PATCH" : "POST",
            body,
          );
          await done?.(saved);
        }, new FormData(e.currentTarget));
      }}
    >
      <label>
        Title
        <Input name="title" defaultValue={event?.title} maxLength={200} required />
      </label>
      <label>
        Description
        <Textarea name="description" defaultValue={event?.description} maxLength={5000} required />
      </label>
      <label>
        Venue
        <Input name="venue" defaultValue={event?.venue} maxLength={300} required />
      </label>
      <label>
        Capacity
        <Input
          name="capacity"
          type="number"
          min={1}
          max={2147483647}
          defaultValue={event?.capacity}
          required
        />
      </label>
      <label>
        Starts (local time)
        <Input
          name="startTime"
          type="datetime-local"
          step="any"
          defaultValue={local(event?.startTime)}
          required
        />
      </label>
      <label>
        Registration closes (local time)
        <Input
          name="registrationDeadline"
          type="datetime-local"
          step="any"
          defaultValue={local(event?.registrationDeadline)}
          required
        />
      </label>
      {!event && (
        <label className="flex gap-2">
          <input type="checkbox" name="reserve" />
          Reserve a seat for me
        </label>
      )}
      <Button type="submit">{event ? "Save changes" : "Create event"}</Button>
    </form>
  );
}
