import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";

export type EventInput = {
  title: string;
  description: string;
  venue: string;
  startTime: Date;
  capacity: number;
  registrationDeadline: Date;
};

export type EventRow = EventInput & {
  id: string;
  organizerId: string;
  cancelledAt: Date | null;
  confirmedCount: number;
  waitlistCount: number;
};

function timestamp(value: unknown, key: string) {
  if (typeof value !== "string" ||
      !/^\d{4}-\d\d-\d\dT[0-2]\d:[0-5]\d(:[0-5]\d(\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/.test(value) ||
      value.slice(11,13) > "23" || !Number.isFinite(Date.parse(value)) ||
      new Date(value.slice(0,10)).toISOString().slice(0,10) !== value.slice(0,10)) {
    throw new BadRequestException(key + " must be a valid ISO timestamp with timezone");
  }
  return new Date(value);
}

export function eventInput(body: unknown, current?: EventRow, now = new Date()): EventInput {
  const fields = ["title", "description", "venue", "startTime", "capacity", "registrationDeadline"];
  if (!body || typeof body !== "object" || Array.isArray(body) || !Object.keys(body).length ||
      Object.keys(body).some(key => !fields.includes(key))) {
    throw new BadRequestException("Expected event fields only");
  }
  const input = body as Record<string, unknown>;
  function text(key: "title" | "description" | "venue", limit: number) {
    const value = Object.hasOwn(input, key) ? input[key] : current?.[key];
    if (typeof value !== "string" || !value.trim() || value.trim().length > limit || value.includes("\0")) {
      throw new BadRequestException(key + " must contain 1 to " + limit + " characters");
    }
    return value.trim();
  }
  const capacity = Object.hasOwn(input, "capacity") ? input.capacity : current?.capacity;
  if (typeof capacity !== "number" || !Number.isInteger(capacity) || capacity < 1 || capacity > 2147483647) {
    throw new BadRequestException("Capacity must be a positive integer");
  }
  if (current && capacity < current.confirmedCount) {
    throw new ConflictException("Capacity cannot fall below the confirmed count");
  }
  const startTime = current && !Object.hasOwn(input, "startTime")
    ? current.startTime : timestamp(input.startTime, "startTime");
  const registrationDeadline = current && !Object.hasOwn(input, "registrationDeadline")
    ? current.registrationDeadline : timestamp(input.registrationDeadline, "registrationDeadline");
  if (startTime <= now || registrationDeadline > startTime || (!current && registrationDeadline <= now)) {
    throw new BadRequestException("Check the start time and registration deadline");
  }
  return { title: text("title", 200), description: text("description", 5000), venue: text("venue", 300),
    startTime, capacity, registrationDeadline };
}

export function creationInput(body: unknown, now = new Date()) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new BadRequestException("Expected an event object");
  }
  const { registerOrganizer = false, ...fields } = body as Record<string, unknown>;
  if (typeof registerOrganizer !== "boolean") {
    throw new BadRequestException("registerOrganizer must be a boolean");
  }
  return { ...eventInput(fields, undefined, now), registerOrganizer };
}

export function cancellationDeadline(startTime: Date) {
  return new Date(startTime.getTime() - 30 * 60_000);
}

export function requireOrganizer(event: EventRow, userId: string) {
  if (event.organizerId !== userId) throw new ForbiddenException("Organizer access required");
}

export function availability(event: EventRow, now = new Date()) {
  const seatsLeft = event.cancelledAt ? 0 : event.capacity - event.confirmedCount;
  const status = event.cancelledAt ? "CANCELLED" : event.startTime <= now ? "STARTED"
    : event.registrationDeadline <= now ? "CLOSED" : seatsLeft ? "OPEN" : "WAITLIST_OPEN";
  return { ...event, seatsLeft, status, cancellationDeadline: cancellationDeadline(event.startTime) };
}
