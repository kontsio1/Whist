const fs = require("fs")
const path = require("path")

const MIGRATIONS_DIR = path.join(__dirname, "migrations")
// One number for "a migration run is in progress": a second server starting at the same time waits for the first.
const LOCK_KEY = 7314001

/** The migration files, oldest first: NNN_some_name.sql (NNN is the version). */
function listMigrations(dir = MIGRATIONS_DIR) {
    return fs.readdirSync(dir)
        .filter(file => /^\d+_.+\.sql$/.test(file))
        .sort()
        .map(file => ({version: Number(file.split("_")[0]), name: file, sql: fs.readFileSync(path.join(dir, file), "utf8")}))
}

/**
 * Applies the migrations that are not recorded in schema_migrations yet, each in its own transaction, so a failure
 * leaves the database as it was before that migration. Safe to run any number of times and from several processes.
 * Returns the names of the migrations applied by this run.
 */
async function migrate(db, dir = MIGRATIONS_DIR) {
    const client = await db.connect()
    const applied = []
    try {
        await client.query("SELECT pg_advisory_lock($1)", [LOCK_KEY])
        await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
            version    INT PRIMARY KEY,
            name       TEXT        NOT NULL,
            applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`)
        const done = new Set((await client.query("SELECT version FROM schema_migrations")).rows.map(r => r.version))
        for (const migration of listMigrations(dir)) {
            if (done.has(migration.version)) continue
            try {
                await client.query("BEGIN")
                await client.query(migration.sql)
                await client.query("INSERT INTO schema_migrations (version, name) VALUES ($1, $2)", [migration.version, migration.name])
                await client.query("COMMIT")
            } catch (err) {
                await client.query("ROLLBACK").catch(() => {})
                err.message = `Migration ${migration.name} failed: ${err.message}`
                throw err
            }
            console.log("Applied migration", migration.name)
            applied.push(migration.name)
        }
    } finally {
        await client.query("SELECT pg_advisory_unlock($1)", [LOCK_KEY]).catch(() => {})
        client.release()
    }
    return applied
}

module.exports = {migrate, listMigrations}

// `npm run migrate` (also what seed-dev / seed-prod now run): applies the migrations and exits.
if (require.main === module) {
    const db = require("./connection")
    migrate(db)
        .then(applied => console.log(applied.length ? `Applied ${applied.length} migration(s)` : "Database is up to date"))
        .catch(err => { console.error(err.message); process.exitCode = 1 })
        .finally(() => db.end())
}
