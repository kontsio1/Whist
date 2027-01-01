// GET /career-games: every game, all statuses, in the order played, in the shape of GET /games/:id (real Express app and Postgres).
const test = require('node:test')
const assert = require('node:assert')
const {hasDb, createEnv} = require('../testSupport')

let env
test.before(async () => { if (hasDb) env = await createEnv({withApp: true}) })
test.after(async () => { if (env) await env.close() })
const get = url => env.get(url)
const post = (url, body) => env.post(url, body)
const put = (url, body) => env.request('PUT', url, body)

const newPlayer = async name => (await post('/players', {name})).body
const newGame = async (a, b) => (await post('/games', {players: [a.id, b.id]})).body
const round = (calls, tricks) => ({entries: calls.map((c, i) => ({seat: i + 1, calls: c, tricks: tricks[i]}))})
async function play(game, n) {
    for (const r of game.rounds.slice(0, n)) {
        const res = await put(`/games/${game.id}/rounds/${r.roundNo}`, round([0, 0], [r.cards, 0]))
        assert.strictEqual(res.status, 200, JSON.stringify(res.body))
    }
}

test('career games: nothing on an empty server', {skip: !hasDb}, async () => {
    const res = await get('/career-games')
    assert.strictEqual(res.status, 200)
    assert.deepStrictEqual(res.body, [])
})

test('career games: every game in the order played, any status, same shape as GET /games/:id', {skip: !hasDb}, async () => {
    const ann = await newPlayer('Career Ann'), ben = await newPlayer('Career Ben')
    const g1 = await newGame(ann, ben); await play(g1, g1.rounds.length) // finished
    const g2 = await newGame(ben, ann); await play(g2, 3)                // abandoned by the next game
    const g3 = await newGame(ann, ben); await play(g3, 2)                // in progress
    const before = JSON.stringify((await get('/career-games')).body)
    const res = await get('/career-games')
    assert.strictEqual(res.status, 200)
    assert.strictEqual(JSON.stringify(res.body), before) // read-only: asking twice changes nothing
    assert.deepStrictEqual(res.body.map(g => [g.id, g.status]), [[g1.id, 'finished'], [g2.id, 'abandoned'], [g3.id, 'in_progress']])
    for (const g of res.body) assert.deepStrictEqual(g, (await get(`/games/${g.id}`)).body)
    // the seats follow the order the game was set up in, the rounds are all there, with nulls where nothing is entered
    assert.deepStrictEqual(res.body[1].players.map(p => p.playerId), [ben.id, ann.id])
    assert.strictEqual(res.body[0].rounds.length, g1.rounds.length)
    assert.ok(res.body[0].rounds.every(r => r.entries.every(e => e.calls !== null && e.tricks !== null && e.score !== null)))
    const last = res.body[2].rounds
    assert.ok(last[0].entries.every(e => e.score !== null) && last[2].entries.every(e => e.calls === null && e.score === null))
})

test('career games: no other endpoint changed, POST is not allowed', {skip: !hasDb}, async () => {
    assert.strictEqual((await post('/career-games', {})).status, 404)
    assert.strictEqual((await get('/player-stats')).status, 200)
})
