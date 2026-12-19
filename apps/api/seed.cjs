const { Client } = require("pg");
const { hashPassword } = require("./src/auth");

async function seed() {
  if (process.env.NODE_ENV !== "development") throw new Error("Seed only in development");
  const client = new Client();
  await client.connect();
  try {
    await client.query("BEGIN");
    for (const name of ["host", "ada", "sam", "lee"]) {
      await client.query(
        "INSERT INTO users(email, password_hash) VALUES ($1,$2) ON CONFLICT (email) DO NOTHING",
        [name + "@example.test", await hashPassword("DemoSeats!42")]);
    }
    await client.query(`
      INSERT INTO events(id, organizer_id, title, description, venue, start_time, capacity, registration_deadline)
      SELECT '00000000-0000-4000-8000-000000000001', id, 'Pottery workshop',
             'Make a hand-built clay cup.', 'Studio 2', date_trunc('second',now()) + interval '7 days', 2, date_trunc('second',now()) + interval '6 days'
      FROM users WHERE email = 'host@example.test'
      ON CONFLICT (id) DO NOTHING`);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}
seed().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
