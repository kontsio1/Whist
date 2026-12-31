// Migrations on a real Postgres, in private schemas that are dropped afterwards (see testSupport.js).
const test = require('node:test')
const assert = require('node:assert')
const {hasDb, createEnv} = require('../testSupport')

let env
test.before(async () => { if (hasDb) env = await createEnv({withApp: false}) })
test.after(async () => { if (env) await env.close() })

test('migrations: applied once, a second run changes nothing, and the old wide tables are replaced', {skip: !hasDb}, async () => {
    await env.migrate(env.db) // first run: builds the schema
    assert.deepStrictEqual(await env.migrate(env.db), []) // second run: nothing to do
    const {rows} = await env.db.query('SELECT version, name FROM schema_migrations ORDER BY version')
    assert.deepStrictEqual(rows.map(r => r.version), [1])
    const tables = (await env.db.query("SELECT table_name FROM information_schema.tables WHERE table_schema = $1", [env.schema]))
        .rows.map(r => r.table_name)
    for (const t of ['players', 'games', 'game_players', 'rounds', 'round_entries', 'schema_migrations']) assert.ok(tables.includes(t), t)
    for (const t of ['users', 'dealer', 'roundscalls', 'roundstricks', 'roundsscores']) assert.ok(!tables.includes(t), t)

    // The current database: old tables with a game in them. The migration drops them and builds the new ones.
    const {Pool} = require('pg')
    await env.bootstrap.query(`CREATE SCHEMA ${env.schema}_legacy`)
    await env.bootstrap.query(`CREATE TABLE ${env.schema}_legacy.users (Id SERIAL primary key, Username varchar);
        CREATE TABLE ${env.schema}_legacy.roundsCalls (roundNo SERIAL PRIMARY KEY, player1 INT, player2 INT);
        CREATE TABLE ${env.schema}_legacy.dealer (roundno SERIAL PRIMARY KEY, cards INT, dealerPlayer VARCHAR);
        INSERT INTO ${env.schema}_legacy.users (Username) VALUES ('old'), ('game');`)
    const legacy = new Pool({options: `-c search_path=${env.schema}_legacy`})
    try {
        assert.deepStrictEqual(await env.migrate(legacy), ['001_game_history.sql'])
        assert.deepStrictEqual(await env.migrate(legacy), [])
        const left = (await legacy.query("SELECT table_name FROM information_schema.tables WHERE table_schema = $1", [`${env.schema}_legacy`]))
            .rows.map(r => r.table_name)
        assert.ok(left.includes('games') && !left.includes('roundscalls') && !left.includes('users') && !left.includes('dealer'))
    } finally {
        await legacy.end()
    }
})

test('migrations: two servers starting at once do not collide', {skip: !hasDb}, async () => {
    const {Pool} = require('pg')
    await env.bootstrap.query(`CREATE SCHEMA IF NOT EXISTS ${env.schema}_legacy`)
    await env.bootstrap.query(`DROP SCHEMA ${env.schema}_legacy CASCADE; CREATE SCHEMA ${env.schema}_legacy`)
    const a = new Pool({options: `-c search_path=${env.schema}_legacy`})
    const b = new Pool({options: `-c search_path=${env.schema}_legacy`})
    try {
        const [x, y] = await Promise.all([env.migrate(a), env.migrate(b)])
        assert.strictEqual(x.length + y.length, 1)
    } finally {
        await a.end(); await b.end()
    }
})
