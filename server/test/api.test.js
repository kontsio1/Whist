// The existing endpoints (/users, /dealer, /call, /trick, /calls, /tricks, /scores, /stats/:player) on the real Express app
// and a real Postgres: their request and response shapes must not change (see testSupport.js).
const test = require('node:test')
const assert = require('node:assert')
const {hasDb, createEnv} = require('../testSupport')

let env
test.before(async () => { if (hasDb) env = await createEnv({withApp: true}) })
test.after(async () => { if (env) await env.close() })
const get = url => env.get(url)
const post = (url, body) => env.post(url, body)
const request = (...args) => env.request(...args)
const names = n => ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay'].slice(0, n)
const startGame = n => post('/users', names(n).map(username => ({username})))

test('before any game: the existing endpoints answer without crashing', {skip: !hasDb}, async () => {
    assert.deepStrictEqual((await get('/users')).body, [])
    assert.strictEqual((await get('/dealer')).status, 404)
    assert.deepStrictEqual((await get('/calls')).body, [])
    assert.deepStrictEqual((await get('/tricks')).body, [])
    assert.deepStrictEqual((await get('/scores')).body, [])
    assert.deepStrictEqual((await post('/call', {roundNo: 1, player1: 1})).status, 404)
})

test('existing endpoints keep their request and response shapes', {skip: !hasDb}, async () => {
    const started = await startGame(4)
    assert.strictEqual(started.status, 200)
    assert.deepStrictEqual(started.body, ['Ann', 'Ben', 'Cat', 'Dan'])
    assert.deepStrictEqual((await get('/users')).body, [{id: 1, username: 'Ann'}, {id: 2, username: 'Ben'}, {id: 3, username: 'Cat'}, {id: 4, username: 'Dan'}])

    const dealer = (await get('/dealer')).body
    assert.strictEqual(dealer.length, 25)
    assert.deepStrictEqual(dealer[0], {roundno: 1, cards: 1, dealerplayer: '1'}) // dealerplayer is text, as before
    assert.deepStrictEqual(dealer[4], {roundno: 5, cards: 5, dealerplayer: '1'})
    assert.deepStrictEqual(dealer[24], {roundno: 25, cards: 1, dealerplayer: '1'})
    assert.deepStrictEqual((await get('/calls')).body, [])

    const reset = await post('/dealer', {firstToDeal: 3})
    assert.strictEqual(reset.status, 200)
    assert.strictEqual(reset.body, 'Dealer Updated')
    assert.deepStrictEqual((await get('/dealer')).body.slice(0, 5).map(d => d.dealerplayer), ['3', '4', '1', '2', '3'])

    // round 1: calls 1,0,2,1  tricks 1,1,2,0 -> 12, 2, 14, 0 ; round 2 only has a call so far
    const call = await post('/call', {roundNo: 1, player1: 1})
    assert.strictEqual(call.status, 200)
    assert.strictEqual(call.body, '') // empty body, as before
    assert.deepStrictEqual((await get('/calls')).body, [{roundno: 1, player1: 1, player2: null, player3: null, player4: null}])
    assert.deepStrictEqual((await get('/scores')).body, []) // no tricks row yet
    await post('/call', {roundNo: 1, player2: 0}); await post('/call', {roundNo: 1, player3: 2}); await post('/call', {roundNo: 1, player4: 1})
    await post('/trick', {roundNo: 1, player1: 1})
    assert.deepStrictEqual((await get('/tricks')).body, [{roundno: 1, player1: 1, player2: null, player3: null, player4: null}])
    assert.deepStrictEqual((await get('/scores')).body, [{roundno: 1, player1: 12, player2: null, player3: null, player4: null}])
    await post('/trick', {roundNo: 1, player2: 1}); await post('/trick', {roundNo: 1, player3: 2}); await post('/trick', {roundNo: 1, player4: 0})
    assert.deepStrictEqual((await get('/scores')).body, [{roundno: 1, player1: 12, player2: 2, player3: 14, player4: 0}])
    // a changed call is re-scored: player2 called 1 instead of 0 -> exact
    await post('/call', {roundNo: 1, player2: 1})
    assert.strictEqual((await get('/scores')).body[0].player2, 12)

    // round order rules are as before: a skipped round is refused, the next one is fine
    assert.strictEqual((await post('/call', {roundNo: 3, player1: 1})).status, 400)
    assert.strictEqual((await post('/call', {roundNo: 2, player1: 1})).status, 200)
    assert.deepStrictEqual((await post('/call', {roundNo: 2, player9: 1})).body, {msg: 'Not a valid player key'})
    assert.deepStrictEqual((await post('/trick', {roundNo: 99, player1: 1})).body, {msg: 'Not a valid round'})
    // a seat the game does not have (4 players) is refused
    assert.strictEqual((await post('/call', {roundNo: 2, player5: 1})).status, 400)
    // digit strings (urlencoded bodies) still work
    assert.strictEqual((await request('POST', '/call', undefined, JSON.stringify({roundNo: '2', player2: '1'}))).status, 200)
})

test('existing /stats/:player gives the confusion-matrix numbers it always did', {skip: !hasDb}, async () => {
    await startGame(3)
    // Ann: calls 1,0,2,1 tricks 1,1,2,0 (others are not played). Confusion 3x3: accuracy 2/4
    const rounds = [[1, 1], [0, 1], [2, 2], [1, 0]]
    for (let i = 0; i < rounds.length; i++) {
        await post('/call', {roundNo: i + 1, player1: rounds[i][0]})
        await post('/trick', {roundNo: i + 1, player1: rounds[i][1]})
    }
    const stats = await get('/stats/Ann')
    assert.strictEqual(stats.status, 200)
    assert.strictEqual(stats.body.accuracy, 0.5)
    assert.deepStrictEqual(stats.body.precision, [0, 0.5, 1])
    assert.deepStrictEqual(stats.body.recall, [0, 0.5, 1])
    assert.deepStrictEqual(stats.body.F1Score, [null, 0.5, 1]) // 0/0 is NaN, which JSON writes as null
    assert.strictEqual((await get('/stats/Nobody')).status, 400)
    // a player with no values yet counts as 0 calls and 0 tricks, as before
    assert.strictEqual((await get('/stats/Ben')).body.accuracy, 1)
})
