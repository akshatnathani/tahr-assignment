const test = require("node:test");
const assert = require("node:assert/strict");
require("ts-node").register({
  transpileOnly: true,
  compilerOptions: { module: "commonjs", moduleResolution: "node" },
});
const { currentEvent, canWithdraw } = require("../lib/events");
const { readChallenge, destination } = require("../lib/session");

test("expired and obsolete OTPs are cleared before choosing a redirect", (t) => {
  const old = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  const store = new Map();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key) => store.get(key),
      removeItem: (key) => store.delete(key),
    },
  });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, "sessionStorage", old);
    else delete globalThis.sessionStorage;
  });
  t.mock.method(Date, "now", () => 100);
  const challenge = { mode: "login", challengeId: "example", email: "host@example.test" };
  for (const value of [
    "bad json",
    JSON.stringify(challenge),
    JSON.stringify({ ...challenge, expiresAt: 100 }),
  ]) {
    store.set("tahr-challenge", value);
    assert.equal(readChallenge(), undefined);
    assert.equal(store.size, 0);
  }
  store.set("tahr-challenge", JSON.stringify({ ...challenge, expiresAt: 101 }));
  assert.equal(readChallenge().challengeId, "example");
});

test("event and dashboard bookmarks survive authentication and redirects stay local", () => {
  const path = "/events/00000000-0000-4000-8000-000000000001";
  for (const link of [path, path + "/dashboard"]) assert.equal(destination(link), link);
  for (const next of ["//example.org", "https://example.org", "/login", "Hosting"]) {
    assert.equal(new URL(destination(next), "http://localhost").origin, "http://localhost");
  }
});

test("time advances close registration, preserve cancellation and retire started events", () => {
  const event = {
    startTime: new Date(3000).toISOString(),
    registrationDeadline: new Date(1000).toISOString(),
    cancellationDeadline: new Date(2000).toISOString(),
    myRegistration: { status: "CONFIRMED" },
  };
  for (const status of ["OPEN", "WAITLIST_OPEN"]) {
    const row = { ...event, status };
    assert.equal(currentEvent(row, 999).status, status);
    assert.equal(currentEvent(row, 1000).status, "CLOSED");
    assert.equal(currentEvent(row, 3000).status, "STARTED");
    assert.equal(canWithdraw(row, 2000), true);
    assert.equal(canWithdraw(row, 2001), false);
  }
  const cancelled = { ...event, status: "CANCELLED" };
  assert.equal(currentEvent(cancelled, 4000).status, "CANCELLED");
  assert.equal(canWithdraw(cancelled, 500), false);
  assert.equal(currentEvent({ ...event, status: "CLOSED" }, 500).status, "CLOSED");
});
