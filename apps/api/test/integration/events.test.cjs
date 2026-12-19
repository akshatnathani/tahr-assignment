const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { randomUUID } = require("node:crypto");
const { Pool } = require("pg");
const { EventsService } = require("../../src/events.service");

test("PostgreSQL event lifecycle and simultaneous registrations", async t => {
  const schema = "test_" + randomUUID().replaceAll("-", "");
  const pool = new Pool({ options: "-c search_path=" + schema, connectionTimeoutMillis: 5000 });
  await pool.query("CREATE SCHEMA " + schema).catch(async error => {
    await pool.end();
    throw error;
  });
  t.after(async () => {
    try { await pool.query("DROP SCHEMA " + schema + " CASCADE"); }
    finally { await pool.end(); }
  });
  for (const name of ["001_auth", "002_events"]) {
    await pool.query(readFileSync(__dirname + "/../../migrations/" + name + ".sql", "utf8"));
  }
  const people = Array.from({ length: 8 }, () => randomUUID());
  for (const id of people) {
    await pool.query("INSERT INTO users(id,email,password_hash) VALUES ($1,$2,'unused')", [id,id+"@example.test"]);
  }
  const service = new EventsService({ pool });
  const host = people[0];
  const future = hours => new Date(Date.now() + hours * 3600000).toISOString();
  const data = { title: "Workshop", venue: "Studio", description: "Clay", capacity: 2,
    startTime: future(6), registrationDeadline: future(3) };
  const { id } = await service.create(host, data);
  assert.equal((await service.list())[0].seatsLeft, 2);
  await assert.rejects(service.dashboard(id, people[1]), { status: 403 });
  await assert.rejects(service.edit(id, people[1], { capacity: 4 }), { status: 403 });
  await assert.rejects(service.cancelEvent(id, people[1]), { status: 403 });
  const entries = await Promise.all(people.map(user => service.register(id, user)));
  assert.equal(entries.filter(r => r.status === "CONFIRMED").length, 2);
  assert.equal((await service.detail(id)).status, "WAITLIST_OPEN");
  const board = () => service.dashboard(id, host);
  const { confirmed, waitlisted } = await board();
  assert.deepEqual(waitlisted.map(r => r.waitlistPosition), [1,2,3,4,5,6]);
  const [a,b,c,d] = waitlisted.map(r => r.userId);
  assert.equal((await service.mine(c)).waitlisted[0].waitlistPosition, 3);
  await assert.rejects(service.register(id, a), { status: 409 });
  await assert.rejects(service.edit(id, host, { capacity: 1 }), { status: 409 });
  await service.withdraw(id,b);
  assert.equal((await service.detail(id,c)).myRegistration.waitlistPosition, 2);
  assert.equal((await service.register(id,b)).waitlistPosition, 6);
  await service.withdraw(id,confirmed[0].userId);
  assert.ok((await service.mine(a)).confirmed[0].promotedAt);
  await service.edit(id, host, { capacity: 4, startTime: future(7) });
  for (const user of [c,d]) assert.equal((await service.mine(user)).confirmed[0].scheduleChanged, true);
  assert.equal((await board()).confirmed.length, 4);
  await service.edit(id, host, { registrationDeadline: future(-1) });
  await assert.rejects(service.register(id, confirmed[0].userId), { status: 409 });
  await service.withdraw(id,a);
  assert.equal((await board()).confirmed.length, 4);
  await service.cancelEvent(id, host);
  const cancelled = await board();
  assert.equal(cancelled.cancelled.length, 9);
  assert.equal(cancelled.confirmed.length + cancelled.waitlisted.length, 0);
  assert.equal((await service.mine(b)).pastOrCancelled.length, 2);
  await assert.rejects(service.register(id,host), { status: 409 });

  const hosted = await service.create(host, { ...data, registerOrganizer: true });
  assert.equal(hosted.capacity, 2);
  assert.equal(hosted.seatsLeft, 1);
  assert.equal(hosted.myRegistration.status, "CONFIRMED");
  await assert.rejects(service.register(hosted.id, host), { status: 409 });
  await service.register(hosted.id, a);
  assert.equal((await service.register(hosted.id, b)).waitlistPosition, 1);
  await service.withdraw(hosted.id, host);
  assert.equal((await service.detail(hosted.id, b)).myRegistration.status, "CONFIRMED");
  await service.edit(hosted.id, host, { startTime: future(0.25), registrationDeadline: future(0.2) });
  await assert.rejects(service.withdraw(hosted.id, a), { status: 409 });
  await service.cancelEvent(hosted.id, host);

  const second = await service.create(host, { ...data, registerOrganizer: false });
  assert.equal(second.seatsLeft, 2);
  assert.equal(second.myRegistration, null);
  const duplicate = await Promise.allSettled([service.register(second.id,a),service.register(second.id,a)]);
  assert.equal(duplicate.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(duplicate.find(r => r.status === "rejected").reason.status, 409);
  await pool.query("UPDATE events SET registration_deadline=$2, start_time=$3 WHERE id=$1",
    [second.id, future(-2), future(-1)]);
  await assert.rejects(service.register(second.id,b), { status: 409 });
  await assert.rejects(service.withdraw(second.id,a), { status: 409 });
  assert.ok((await service.mine(a)).pastOrCancelled.some(r => r.eventId === second.id));
});
