const test = require("node:test");
const assert = require("node:assert/strict");
const { AuthService } = require("../src/auth");

const credentials = { email: "  Ada@Example.com ", password: "test password" };

function setup() {
  const deliveries = [];
  const sessions = new Map();
  const users = new Map();
  const auth = new AuthService({
    async find(email) { return users.get(email); },
    async issue(account, hash) {
      const { email } = account;
      if (account.passwordHash) {
        users.set(email, { id: "1", email, password_hash: account.passwordHash });
      }
      const user = { id: users.get(email).id, email };
      sessions.set(hash, user);
      return user;
    },
    async current(hash) { return sessions.get(hash); },
  }, (flow, email, otp) => deliveries.push({ flow, email, otp }));

  async function request(flow = "signup") {
    const response = await auth.begin(flow, credentials, "local");
    assert.deepEqual(Object.keys(response).sort(), ["challengeId", "expiresInSeconds"]);
    const delivery = deliveries.at(-1);
    assert.equal(delivery.email, "ada@example.com");
    assert.equal(delivery.flow, flow);
    assert.match(delivery.otp, /^\d{6}$/);
    return { challengeId: response.challengeId, otp: delivery.otp };
  }
  return { auth, deliveries, sessions, users, request };
}

test("signup and login each require a code before issuing a session", async () => {
  const { auth, users, deliveries, request, sessions } = setup();
  const signup = await request();
  assert.equal(users.size, 0);
  const first = await auth.verify(signup);
  assert.notEqual(users.get(first.user.email).password_hash, credentials.password);
  assert.equal(sessions.has(first.accessToken), false);
  assert.deepEqual(await auth.me("Bearer " + first.accessToken), first.user);
  await assert.rejects(auth.me("Bearer invalid"), { status: 401 });
  await assert.rejects(request(), { status: 409 });
  await assert.rejects(auth.begin("login", { ...credentials, password: "wrong password" }, "local"), { status: 401 });
  assert.equal(deliveries.length, 1);
  const login = await request("login");
  assert.equal(sessions.size, 1);
  const second = await auth.verify(login);
  assert.deepEqual(second.user, first.user);
  assert.notEqual(first.accessToken, second.accessToken);
});

test("replacement invalidates old challenge and concurrent redemption succeeds once", async () => {
  const { auth, request, sessions } = setup();
  const first = await request();
  const second = await request();
  await assert.rejects(auth.verify(first), { status: 401 });
  const results = await Promise.allSettled([auth.verify(second), auth.verify(second)]);
  assert.deepEqual(results.map(r => r.status), ["fulfilled", "rejected"]);
  assert.equal(sessions.size, 1);
});

test("five wrong guesses invalidate the challenge", async () => {
  const { auth, request } = setup();
  const valid = await request();
  const wrong = { ...valid, otp: valid.otp === "000000" ? "000001" : "000000" };
  for (let i = 0; i < 5; i++) await assert.rejects(auth.verify(wrong), { status: 401 });
  await assert.rejects(auth.verify(valid), { status: 401 });
});

test("code expires after five minutes", async t => {
  const { auth, request } = setup();
  const valid = await request();
  const now = Date.now();
  t.mock.method(Date, "now", () => now + 300000);
  await assert.rejects(auth.verify(valid), { status: 401 });
});

test("invalid inputs and repeated login attempts do not send codes", async () => {
  const { auth, deliveries } = setup();
  await assert.rejects(auth.begin("signup", { email: "bad" }, "local"), { status: 400 });
  await assert.rejects(auth.verify(null), { status: 400 });
  for (let i = 0; i < 5; i++) {
    await assert.rejects(auth.begin("login", credentials, "local"), { status: 401 });
  }
  await assert.rejects(auth.begin("login", credentials, "local"), { status: 429 });
  assert.equal(deliveries.length, 0);
});
