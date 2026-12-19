const { readFileSync, readdirSync } = require("node:fs");
const { Client } = require("pg");

async function migrate() {
  const client = new Client();
  await client.connect();
  try {
    const dir = __dirname + "/migrations";
    for (const file of readdirSync(dir).filter(name => name.endsWith(".sql")).sort()) {
      await client.query(readFileSync(dir + "/" + file, "utf8"));
    }
  } finally {
    await client.end();
  }
}

migrate().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
