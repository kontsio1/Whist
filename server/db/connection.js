const { Pool } = require("pg");
const { readFileSync } = require("fs");
const ENV = process.env.NODE_ENV || "development";

require("dotenv").config({
  path: `${__dirname}/../.env.${ENV}`,
});

if (!process.env.PGDATABASE && !process.env.DATABASE_URL) {
  throw new Error("PGDATABASE not set");
}

const config =
  ENV === "production"
    ? {
        connectionString: process.env.DATABASE_URL,
        // DB_SSL=false disables TLS (e.g. a Postgres container on a private Docker network)
        ssl:
          process.env.DB_SSL === "false"
            ? false
            : { ca: readFileSync("./db/ca.crt").toString() },
      }
    : {};
const db = new Pool(config);
// A dropped idle connection (for example the database restarting) is emitted as an 'error' event on the pool,
// which kills the process when nobody listens.
db.on("error", (err) => console.error("Idle database client error:", err.message));

async function testQuery() {
  const client = await db.connect();
  try {
    return (response = await client.query("SELECT 1"));
  } finally {
    client.release();
  }
}

testQuery()
  .then((r) => console.log("Test query:", r.rows[0]["?column?"]))
  .catch((err) => console.error("Test query failed:", err.message));

module.exports = db;
