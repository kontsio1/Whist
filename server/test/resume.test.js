// POST /games/:id/resume on the real Express app and a real Postgres (see testSupport.js).
const test = require('node:test')
const assert = require('node:assert')
const {hasDb, createEnv} = require('../testSupport')

let env
test.before(async () => { if (hasDb) env = await createEnv({withApp: true}) })
test.after(async () => { if (env) await env.close() })
const newGame = async names => (await env.post('/games', {players: names, firstToDeal: 1})).body
const statuses = async () => Object.fromEntries((await env.get('/games')).body.games.map(g => [g.id, g.status]))

test('resuming an abandoned game makes it the one in progress and keeps the other as abandoned', {skip: !hasDb}, async () => {
    const first = await newGame(['Ann', 'Ben'])
    const second = await newGame(['Cat', 'Dan', 'Eve'])
    assert.deepStrictEqual(await statuses(), {[second.id]: 'in_progress', [first.id]: 'abandoned'})
    const res = await env.post(`/games/${first.id}/resume`)
    assert.strictEqual(res.status, 200)
    assert.strictEqual(res.body.id, first.id)
    assert.strictEqual(res.body.status, 'in_progress')
    assert.strictEqual(res.body.players.length, 2) // the whole game comes back, same seats
    assert.deepStrictEqual(await statuses(), {[second.id]: 'abandoned', [first.id]: 'in_progress'})
    assert.strictEqual((await env.get('/games')).body.games.filter(g => g.status === 'in_progress').length, 1)
})

test('resuming keeps the rounds already played and the seating', {skip: !hasDb}, async () => {
    const g = await newGame(['Fay', 'Gus', 'Hal', 'Ivy'])
    for (const [kind, values] of [['call', [1, 1, 0, 0]], ['trick', [1, 0, 0, 0]]]) {
        for (let s = 0; s < 4; s++) await env.post(`/games/${g.id}/${kind}`, {roundNo: 1, [`player${s + 1}`]: values[s]})
    }
    await newGame(['Ann', 'Ben']) // abandons g
    const res = await env.post(`/games/${g.id}/resume`)
    assert.strictEqual(res.status, 200)
    assert.deepStrictEqual(res.body.players.map(p => p.name), ['Fay', 'Gus', 'Hal', 'Ivy'])
    assert.strictEqual(res.body.rounds[0].entries[0].score, 12)
    assert.strictEqual((await env.get('/games')).body.games.find(x => x.id === g.id).roundsPlayed, 1)
})

test('resuming the game already in progress changes nothing', {skip: !hasDb}, async () => {
    const g = await newGame(['Ann', 'Ben'])
    const before = await statuses()
    assert.strictEqual((await env.post(`/games/${g.id}/resume`)).status, 200)
    assert.deepStrictEqual(await statuses(), before)
})

test('a finished game cannot be resumed, an unknown or bad id is refused, and nothing changes', {skip: !hasDb}, async () => {
    const g = await newGame(['Ann', 'Ben'])
    await env.db.query("UPDATE games SET status = 'finished', finished_at = now() WHERE id = $1", [g.id])
    const live = await newGame(['Cat', 'Dan'])
    const before = await statuses()
    assert.strictEqual((await env.post(`/games/${g.id}/resume`)).status, 409)
    assert.strictEqual((await env.post('/games/999999/resume')).status, 404)
    assert.strictEqual((await env.post('/games/abc/resume')).status, 400)
    assert.deepStrictEqual(await statuses(), before)
    assert.strictEqual(before[live.id], 'in_progress')
})

test('the resumed game is the one GET /games?status=in_progress returns', {skip: !hasDb}, async () => {
    const a = await newGame(['Ann', 'Ben'])
    await newGame(['Cat', 'Dan', 'Eve'])
    await env.post(`/games/${a.id}/resume`)
    const live = (await env.get('/games?status=in_progress')).body
    assert.strictEqual(live.total, 1)
    assert.deepStrictEqual(live.games.map(g => g.id), [a.id])
})
