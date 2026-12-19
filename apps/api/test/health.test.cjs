const test = require("node:test");
const assert = require("node:assert/strict");
const { HealthController } = require("../src/health.controller");

test("health checks PostgreSQL on every request", async t => {
  const query = t.mock.fn(async () => ({ rows: [{ result: 1 }] }));
  const controller = new HealthController({ pool: { query } });
  assert.deepEqual(await controller.health(), { status: "ok" });
  assert.deepEqual(await controller.health(), { status: "ok" });
  assert.equal(query.mock.callCount(), 2);
  assert.deepEqual(query.mock.calls[0].arguments, ["SELECT 1"]);
});

test("health returns 503 without exposing database errors", async () => {
  const controller = new HealthController({
    pool: { async query() { throw new Error("private connection details"); } },
  });
  await assert.rejects(controller.health(), error => {
    assert.equal(error.getStatus(), 503);
    assert.equal(error.getResponse().message, "Database unavailable");
    return true;
  });
});
