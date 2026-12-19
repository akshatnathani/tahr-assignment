require("reflect-metadata");
const test = require("node:test");
const assert = require("node:assert/strict");
const { NestFactory } = require("@nestjs/core");
const { AppModule } = require("../src/app.module");
const { eventInput, availability, requireOrganizer } = require("../src/event");
const { EventsService } = require("../src/events.service");
const { EventsController } = require("../src/events.controller");

const input = { title: " Clay ", description: "Make pottery", venue: "Studio", capacity: 2,
  startTime: "2030-06-01T15:00:00+05:30", registrationDeadline: "2030-06-01T09:00:00Z" };
const now = new Date("2030-05-01");
const event = { ...eventInput(input, undefined, now), organizerId: "host", confirmedCount: 2,
  waitlistCount: 0, cancelledAt: null };

test("event validation, partial update and ownership", () => {
  assert.equal(event.title, "Clay");
  assert.equal(event.startTime.toISOString(), "2030-06-01T09:30:00.000Z");
  for (const patch of [{}, { title: " " }, { description: null }, { venue: false }, { capacity: 1.5 },
    { capacity: 0 }, { organizerId: "other" }, { startTime: "2030-02-31T00:00:00Z" },
    { startTime: "2030-06-02" }, { registrationDeadline: "2030-06-01T09:31:00Z" }]) {
    assert.throws(() => eventInput(patch, event, now), { status: 400 });
  }
  assert.throws(() => eventInput({ capacity: 1 }, event, now), { status: 409 });
  assert.equal(eventInput({ capacity: 3 }, event, now).venue, event.venue);
  assert.throws(() => requireOrganizer(event, "other"), { status: 403 });
});

test("availability respects deadline and start boundaries", () => {
  assert.equal(availability(event, now).status, "WAITLIST_OPEN");
  assert.equal(availability({ ...event, confirmedCount: 1 }, now).seatsLeft, 1);
  assert.equal(availability(event, event.registrationDeadline).status, "CLOSED");
  assert.equal(availability(event, event.startTime).status, "STARTED");
  assert.equal(availability({ ...event, cancelledAt: now }, now).status, "CANCELLED");
});

test("Nest resolves all controllers and requires sessions for private operations", async t => {
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  t.after(() => app.close());
  await app.init();
  const controller = app.get(EventsController);
  for (const name of ["create", "edit", "cancelEvent", "register", "withdraw", "dashboard", "mine"]) {
    await assert.rejects(controller[name](), { status: 401 });
  }
});

test("writes lock before checking ownership and roll back on rejection", async () => {
  const calls = [];
  const client = {
    async query(sql) {
      calls.push(sql);
      return { rowCount: 1, rows: [event] };
    },
    release() { calls.push("release"); },
  };
  const service = new EventsService({ pool: { connect: async () => client } });
  await assert.rejects(service.cancelEvent("event", "other"), { status: 403 });
  assert.match(calls[0], /^BEGIN/);
  assert.match(calls[1], /FOR UPDATE/);
  assert.match(calls[2], /event_details/);
  assert.deepEqual(calls.slice(3), ["ROLLBACK", "release"]);
});

test("organizer booking is optional, boolean and creation-only", () => {
  const { creationInput } = require("../src/event");
  assert.equal(creationInput(input, now).registerOrganizer, false);
  assert.equal(creationInput({ ...input, registerOrganizer: true }, now).registerOrganizer, true);
  assert.throws(() => creationInput({ ...input, registerOrganizer: "false" }, now), { status: 400 });
  assert.throws(() => eventInput({ registerOrganizer: true }, event, now), { status: 400 });
});

test("withdrawal is allowed exactly at the cutoff and blocked one millisecond later", async t => {
  const deadline = availability(event, now).cancellationDeadline;
  assert.equal(deadline.toISOString(), "2030-06-01T09:00:00.000Z");
  t.mock.timers.enable({ apis: ["Date"], now: deadline.getTime() });
  let writes = 0;
  const client = {
    async query(sql) {
      if (sql.includes("UPDATE registrations")) writes++;
      return { rowCount: 1, rows: [event] };
    },
    release() {},
  };
  const service = new EventsService({ pool: { connect: async () => client } });
  await service.withdraw("event", "attendee");
  t.mock.timers.tick(1);
  await assert.rejects(service.withdraw("event", "other"), { status: 409 });
  assert.equal(writes, 1);
});
