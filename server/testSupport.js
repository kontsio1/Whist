// Shared set-up for the tests that need a real Postgres: a private schema (dropped afterwards) and, when asked for,
// the real Express app listening on a free port. Point PGHOST / PGUSER / PGPASSWORD / PGDATABASE (or DATABASE_URL)
// at a Postgres to run them; without one they are skipped and `npm test` still runs the unit tests.
const http = require('node:http')

const hasDb = Boolean(process.env.PGDATABASE || process.env.DATABASE_URL)
if (!hasDb) {
    console.log('NOTE: no PGDATABASE / DATABASE_URL set, so the Postgres tests (migrations, api, games) are SKIPPED. Set PGHOST, PGUSER, PGPASSWORD and PGDATABASE to run them.')
}

async function createEnv({withApp = false} = {}) {
    const {Client} = require('pg')
    const schema = `whist_test_${process.pid}_${Date.now()}_${Math.floor(Math.random() * 1e6)}`
    const bootstrap = new Client()
    await bootstrap.connect()
    try {
        await bootstrap.query(`CREATE SCHEMA ${schema}`)
    } catch (err) {
        await bootstrap.end()
        throw err
    }
    process.env.PGOPTIONS = `-c search_path=${schema}`
    const db = require('./db/connection')
    const {migrate} = require('./db/migrate')
    const env = {schema, bootstrap, db, migrate, server: undefined, port: undefined}
    if (withApp) {
        await migrate(db)
        const {app} = require('./app')
        env.server = app.listen(0)
        await new Promise(resolve => env.server.once('listening', resolve))
        env.port = env.server.address().port
        env.request = (method, url, body, raw) => request(env.port, method, url, body, raw)
        env.get = url => env.request('GET', url)
        env.post = (url, body) => env.request('POST', url, body)
    }
    env.close = async () => {
        env.server && env.server.close()
        await db.end()
        await bootstrap.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
        await bootstrap.query(`DROP SCHEMA IF EXISTS ${schema}_legacy CASCADE`)
        await bootstrap.end()
    }
    return env
}

function request(port, method, url, body, raw) {
    const data = raw !== undefined ? raw : body === undefined ? null : JSON.stringify(body)
    return new Promise(resolve => {
        const req = http.request({host: '127.0.0.1', port, path: url, method, agent: false,
            headers: data === null ? {} : {'content-type': 'application/json', 'content-length': Buffer.byteLength(data)}}, res => {
            let text = ''
            res.on('data', c => text += c)
            res.on('end', () => { let json; try { json = JSON.parse(text) } catch { json = text } resolve({status: res.statusCode, body: json}) })
        })
        req.on('error', e => resolve({status: 0, body: String(e)}))
        if (data !== null) req.write(data)
        req.end()
    })
}

module.exports = {hasDb, createEnv}
