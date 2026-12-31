// Players, games, history, editing by id and statistics on the real Express app and a real Postgres (see testSupport.js).
const test = require('node:test')
const assert = require('node:assert')
const {hasDb, createEnv} = require('../testSupport')

let env
test.before(async () => { if (hasDb) env = await createEnv({withApp: true}) })
test.after(async () => { if (env) await env.close() })
const get = url => env.get(url)
const post = (url, body) => env.post(url, body)
const request = (...args) => env.request(...args)
const db = {query: (...args) => env.db.query(...args)}
const names = n => ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay'].slice(0, n)
const newGame = (players, firstToDeal = 1) => post('/games', {players, firstToDeal})
const startGame = n => newGame(names(n))
// Writes a whole round of a game: calls then tricks for every seat.
async function playRound(gameId, roundNo, calls, tricks) {
    for (let s = 0; s < calls.length; s++) assert.strictEqual((await post(`/games/${gameId}/call`, {roundNo, [`player${s + 1}`]: calls[s]})).status, 200)
    for (let s = 0; s < tricks.length; s++) assert.strictEqual((await post(`/games/${gameId}/trick`, {roundNo, [`player${s + 1}`]: tricks[s]})).status, 200)
}

test('before any game, the list of games is empty', {skip: !hasDb}, async () => {
    assert.deepStrictEqual((await get('/games')).body, {total: 0, limit: 20, offset: 0, games: []})
    assert.deepStrictEqual((await get('/players')).body, [])
})

test('a whole game is saved as it is played, finishes when the last round is complete, and shows in history', {skip: !hasDb}, async () => {
    const before = (await get('/games')).body.total
    const current = (await startGame(3)).body
    assert.strictEqual(current.status, 'in_progress')
    assert.strictEqual(current.finishedAt, null)
    const rounds = current.rounds
    assert.strictEqual(rounds.length, 33)
    for (const r of rounds.slice(0, -1)) await playRound(current.id, r.roundNo, [0, 1, 0].map(v => Math.min(v, r.cards)), [0, 1, 0].map(v => Math.min(v, r.cards)))
    assert.strictEqual((await get(`/games/${current.id}`)).body.status, 'in_progress')
    const last = rounds[rounds.length - 1]
    // the last round: write everything except the very last trick first
    for (let s = 1; s <= 3; s++) await post(`/games/${current.id}/call`, {roundNo: last.roundNo, [`player${s}`]: 0})
    await post(`/games/${current.id}/trick`, {roundNo: last.roundNo, player1: 0}); await post(`/games/${current.id}/trick`, {roundNo: last.roundNo, player2: 1})
    assert.strictEqual((await get(`/games/${current.id}`)).body.status, 'in_progress')
    await post(`/games/${current.id}/trick`, {roundNo: last.roundNo, player3: 0})
    const done = (await get(`/games/${current.id}`)).body
    assert.strictEqual(done.status, 'finished')
    assert.ok(done.finishedAt)
    assert.strictEqual(done.rounds.length, 33)
    assert.ok(done.rounds.every(r => r.entries.every(e => e.calls !== null && e.tricks !== null && e.score !== null && e.callsAt && e.tricksAt)))
    assert.strictEqual((await get('/games')).body.total, before + 1)
})

test('history: three games stay listed with players, rounds, calls, tricks and scores', {skip: !hasDb}, async () => {
    const before = (await get('/games')).body.total
    const first = (await newGame(['Zed', 'Yan'])).body.id
    await post(`/games/${first}/call`, {roundNo: 1, player1: 1}); await post(`/games/${first}/trick`, {roundNo: 1, player1: 1})
    const second = (await newGame(['zed', ' YAN ', 'Xia'])).body.id
    await post(`/games/${second}/call`, {roundNo: 1, player3: 0}); await post(`/games/${second}/trick`, {roundNo: 1, player3: 0})
    await newGame(['Xia', 'Zed'])
    const list = (await get('/games')).body
    assert.strictEqual(list.total, before + 3)
    const [g3, g2, g1] = list.games
    assert.deepStrictEqual([g1.status, g2.status, g3.status], ['abandoned', 'abandoned', 'in_progress'])
    assert.deepStrictEqual(g1.players.map(p => p.name), ['Zed', 'Yan'])
    assert.deepStrictEqual(g1.players.map(p => p.totalScore), [12, 0])
    assert.deepStrictEqual(g2.players.map(p => p.totalScore), [0, 0, 10])
    // the same people, whatever case or spacing they were typed with
    assert.strictEqual(g1.players[0].playerId, g3.players[1].playerId) // Zed
    assert.strictEqual(g1.players[1].playerId, g2.players[1].playerId) // Yan
    assert.strictEqual(g2.players[2].playerId, g3.players[0].playerId) // Xia
    const full = (await get(`/games/${g1.id}`)).body
    assert.deepStrictEqual(full.players.map(p => p.nameInGame), ['Zed', 'Yan'])
    assert.deepStrictEqual(full.rounds[0].entries[0], {seat: 1, calls: 1, tricks: 1, score: 12, callsAt: full.rounds[0].entries[0].callsAt, tricksAt: full.rounds[0].entries[0].tricksAt})
    assert.strictEqual(full.rounds.length, 51) // 2 players: 52 deals, the last (0-card) one is dropped
})

test('players: create or find by name, rename with the same rule, list games of a player', {skip: !hasDb}, async () => {
    const created = await post('/players', {name: '  Mo  Salah '})
    assert.strictEqual(created.status, 201)
    assert.strictEqual(created.body.name, 'Mo Salah')
    const again = await post('/players', {name: 'mo salah'})
    assert.strictEqual(again.status, 200)
    assert.strictEqual(again.body.id, created.body.id)
    const other = await post('/players', {name: 'Mo Salah Jr'})
    assert.strictEqual(other.status, 201)
    assert.notStrictEqual(other.body.id, created.body.id)

    assert.strictEqual((await request('PATCH', `/players/${other.body.id}`, {name: ' MO SALAH'})).status, 409) // taken
    assert.deepStrictEqual((await request('PATCH', `/players/${other.body.id}`, {name: ' '})).status, 400)
    assert.strictEqual((await request('PATCH', '/players/99999', {name: 'Nobody'})).status, 404)
    const renamed = await request('PATCH', `/players/${other.body.id}`, {name: 'Junior'})
    assert.strictEqual(renamed.status, 200)
    assert.strictEqual(renamed.body.name, 'Junior')
    assert.strictEqual((await request('PATCH', `/players/${created.body.id}`, {name: 'MO SALAH'})).body.name, 'MO SALAH') // only the case changes

    const all = (await get('/players')).body
    assert.ok(all.some(p => p.id === created.body.id && p.name === 'MO SALAH' && p.gamesPlayed === 0))
    assert.strictEqual((await get(`/players/${created.body.id}`)).body.id, created.body.id)
    assert.strictEqual((await get('/players/abc')).status, 400)
    assert.strictEqual((await get('/players/99999')).status, 404)

    // games of one person
    const zed = all.find(p => p.name === 'Zed')
    const games = (await get(`/players/${zed.id}/games`)).body
    assert.ok(games.total >= 3)
    assert.ok(games.games.every(g => g.players.some(p => p.playerId === zed.id)))
    assert.strictEqual((await get(`/players/${zed.id}/games?limit=1&offset=1`)).body.games.length, 1)
    assert.strictEqual((await get(`/players/${zed.id}/games?status=in_progress`)).body.games.every(g => g.status === 'in_progress'), true)
})

test('games by id: create from ids and names, edit any game, scores recalculated, statistics from raw data', {skip: !hasDb}, async () => {
    const a = (await post('/players', {name: 'Stat Ann'})).body
    const made = await post('/games', {players: [a.id, 'Stat Ben', 'stat ann2'], firstToDeal: 2})
    assert.strictEqual(made.status, 201)
    const id = made.body.id
    assert.deepStrictEqual(made.body.players.map(p => p.name), ['Stat Ann', 'Stat Ben', 'stat ann2'])
    assert.strictEqual(made.body.players[0].playerId, a.id)
    assert.strictEqual(made.body.rounds[0].dealerSeat, 2)
    assert.strictEqual(made.body.status, 'in_progress')

    // another game starts, so this one is abandoned: it can still be edited by id
    await startGame(2)
    const rounds = [[1, 1], [0, 1], [2, 2], [1, 0]]
    for (let i = 0; i < rounds.length; i++) {
        assert.strictEqual((await post(`/games/${id}/call`, {roundNo: i + 1, player1: rounds[i][0]})).status, 200)
        const t = await post(`/games/${id}/trick`, {roundNo: i + 1, player1: rounds[i][1]})
        assert.strictEqual(t.status, 200)
        assert.strictEqual(t.body.score, rounds[i][0] === rounds[i][1] ? rounds[i][1] * 2 + 10 : rounds[i][1] * 2)
    }
    const game = (await get(`/games/${id}`)).body
    assert.strictEqual(game.players[0].totalScore, 28) // 12 + 2 + 14 + 0
    assert.strictEqual(game.status, 'abandoned') // the 2-player game was started after it

    const stats = (await get(`/games/${id}/players/${a.id}/stats`)).body
    assert.deepStrictEqual({...stats, confusion: undefined}, {
        gameId: id, seat: 1, playerId: a.id, name: 'Stat Ann', roundsPlayed: 4, totalScore: 28, exactCalls: 2,
        overCalls: 1, underCalls: 1, totalCalled: 4, totalTricks: 4, confusion: undefined,
    })
    assert.strictEqual(stats.confusion.accuracy, 0.5)
    assert.deepStrictEqual(stats.confusion.precision, [0, 0.5, 1])
    const all = (await get(`/games/${id}/stats`)).body
    assert.strictEqual(all.players.length, 3)
    assert.strictEqual(all.players[1].roundsPlayed, 0)
    assert.strictEqual(all.players[1].confusion, null) // nothing played: no statistics rather than an error

    // correcting a past entry re-scores it and the totals follow
    await post(`/games/${id}/call`, {roundNo: 4, player1: 0})
    assert.strictEqual((await get(`/games/${id}`)).body.players[0].totalScore, 38)
    // the game started after it (2 players) was not touched
    const newest = (await get('/games?limit=1')).body.games[0]
    assert.deepStrictEqual([newest.playerCount, newest.roundsPlayed], [2, 0])
})

test('the old one-live-game endpoints are gone', {skip: !hasDb}, async () => {
    for (const [method, url, body] of [
        ['GET', '/users'], ['POST', '/users', [{username: 'Ann'}]], ['GET', '/dealer'], ['POST', '/dealer', {firstToDeal: 1}],
        ['GET', '/calls'], ['GET', '/tricks'], ['GET', '/scores'], ['POST', '/call', {roundNo: 1, player1: 1}],
        ['POST', '/trick', {roundNo: 1, player1: 1}], ['GET', '/stats/Ann'],
    ]) {
        const res = await request(method, url, body)
        assert.strictEqual(res.status, 404, `${method} ${url} -> ${res.status}`)
    }
})

test('bad ids, bodies and paths get a clear error and never stop the server', {skip: !hasDb}, async () => {
    for (const [method, url, body, status] of [
        ['GET', '/games/abc', undefined, 400], ['GET', '/games/0', undefined, 400], ['GET', '/games/99999999999', undefined, 400],
        ['GET', '/games/99999', undefined, 404], ['GET', '/games/' + encodeURIComponent('1; DROP TABLE games'), undefined, 400],
        ['GET', '/games?limit=0', undefined, 400], ['GET', '/games?limit=1000', undefined, 400], ['GET', '/games?offset=-1', undefined, 400],
        ['GET', '/games?status=nope', undefined, 400],
        ['POST', '/games', {}, 400], ['POST', '/games', {players: []}, 400], ['POST', '/games', {players: [1, 2, 3, 4, 5, 6, 7]}, 400],
        ['POST', '/games', {players: [99999]}, 400], ['POST', '/games', {players: [{}]}, 400], ['POST', '/games', {players: ['  ']}, 400],
        ['POST', '/games', {players: ['A', 'a']}, 400], ['POST', '/games', {players: ['A', 'B'], firstToDeal: 3}, 400],
        ['POST', '/games/1/call', {roundNo: 1, player1: 2147483647}, 400], ['POST', '/games/1/trick', {roundNo: 1, player1: 99999}, 400],
        ['POST', '/games/99999/call', {roundNo: 1, player1: 1}, 404], ['POST', '/games/abc/trick', {roundNo: 1, player1: 1}, 400],
        ['GET', '/games/99999/stats', undefined, 404], ['GET', '/games/1/players/99999/stats', undefined, 404],
        ['POST', '/players', {}, 400], ['POST', '/players', {name: 5}, 400], ['POST', '/players', {name: 'x'.repeat(200)}, 400],
        ['POST', '/games/1/call', null, 400], ['POST', '/games/1/trick', [], 400],
        ['GET', '/nope', undefined, 404], ['POST', '/nope', {}, 404], ['DELETE', '/games/1', undefined, 404],
    ]) {
        const res = await request(method, url, body === null ? undefined : body, body === null ? 'null' : undefined)
        assert.strictEqual(res.status, status, `${method} ${url} ${JSON.stringify(body)} -> ${res.status} ${JSON.stringify(res.body)}`)
    }
    // broken JSON
    const broken = await request('POST', '/games/1/call', undefined, '{"roundNo": 1,')
    assert.strictEqual(broken.status, 400)
    assert.strictEqual((await get('/')).status, 200)
})

test('simultaneous writes: no crash, no duplicate rows, every write counted, one game in progress', {skip: !hasDb}, async () => {
    // five "new game" requests at once: exactly one stays in progress
    const results = await Promise.all(Array.from({length: 5}, () => startGame(4)))
    assert.ok(results.every(r => r.status === 201), JSON.stringify(results.map(r => r.status)))
    assert.strictEqual((await get('/games?status=in_progress')).body.total, 1)
    const id = (await get('/games?status=in_progress')).body.games[0].id

    // every player's call twice at once, then all tricks together with reads, for the first 5 rounds
    for (let round = 1; round <= 5; round++) {
        const calls = [1, 2, 3, 4].flatMap(s => [post(`/games/${id}/call`, {roundNo: round, [`player${s}`]: 1}), post(`/games/${id}/call`, {roundNo: round, [`player${s}`]: 1})])
        const res = await Promise.all([...calls, get(`/games/${id}`), get('/games')])
        assert.ok(res.every(r => r.status === 200), JSON.stringify(res.map(r => r.status)))
        const t = await Promise.all([1, 2, 3, 4].flatMap(s => [post(`/games/${id}/trick`, {roundNo: round, [`player${s}`]: 1}), get(`/games/${id}`)]))
        assert.ok(t.every(r => r.status === 200), JSON.stringify(t.map(r => r.status)))
    }
    const {rows} = await db.query(`SELECT count(*)::int AS n, count(DISTINCT (game_id, round_no, seat))::int AS d
                                   FROM round_entries WHERE game_id = $1`, [id])
    assert.deepStrictEqual(rows[0], {n: 20, d: 20})
    assert.deepStrictEqual((await get(`/games/${id}`)).body.rounds.slice(0, 5).map(r => r.entries[0].score), [12, 12, 12, 12, 12])
    assert.strictEqual((await get('/')).status, 200)
})
