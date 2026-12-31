// Player pages, deleting, anonymising and editing a round, on the real Express app and a real Postgres (see testSupport.js).
const test = require('node:test')
const assert = require('node:assert')
const {hasDb, createEnv} = require('../testSupport')

let env
test.before(async () => { if (hasDb) env = await createEnv({withApp: true}) })
test.after(async () => { if (env) await env.close() })
const get = url => env.get(url)
const post = (url, body) => env.post(url, body)
const put = (url, body) => env.request('PUT', url, body)
const del = url => env.request('DELETE', url)
const q = (sql, params) => env.db.query(sql, params)
const count = async table => (await q(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n

const newPlayer = async name => (await post('/players', {name})).body
// A 2-player game between existing players (seat order as given); the one in progress is abandoned.
const newGame = async (a, b) => (await post('/games', {players: [a.id, b.id]})).body
// The edit body for a round: calls and tricks per seat.
const round = (calls, tricks) => ({entries: calls.map((c, i) => ({seat: i + 1, calls: c, tricks: tricks[i]}))})
// Plays rounds 1..n of a 2-player game by PUT: nobody's call is right, seat `winner` takes every trick.
async function play(game, n, winner = 1) {
    for (const r of game.rounds.slice(0, n)) {
        const tricks = [0, 0]; tricks[winner - 1] = r.cards
        const res = await put(`/games/${game.id}/rounds/${r.roundNo}`, round([0, 0], tricks))
        assert.strictEqual(res.status, 200, JSON.stringify(res.body))
    }
}
const total = async (gameId, seat) => (await q('SELECT COALESCE(SUM(score),0)::int AS t FROM round_entries WHERE game_id = $1 AND seat = $2', [gameId, seat])).rows[0].t

test('player statistics count finished games only, from the raw rows, ties win for both', {skip: !hasDb}, async () => {
    const ann = await newPlayer('Stat Ann'), ben = await newPlayer('Stat Ben'), cat = await newPlayer('Stat Cat')
    assert.deepStrictEqual((await get(`/players/${ann.id}/stats`)).body,
        {playerId: ann.id, name: 'Stat Ann', anonymised: false, gamesPlayed: 0, finishedGames: 0, wins: 0, averageScore: null, best: null, worst: null})
    const g1 = await newGame(ann, ben); await play(g1, g1.rounds.length, 1) // Ann wins
    const g2 = await newGame(ann, cat); await play(g2, g2.rounds.length, 2) // Cat wins
    const g3 = await newGame(ann, ben); await play(g3, 3, 1) // unfinished: must not count
    const s = (await get(`/players/${ann.id}/stats`)).body
    assert.strictEqual((await get(`/games/${g1.id}`)).body.status, 'finished')
    assert.strictEqual((await get(`/games/${g3.id}`)).body.status, 'in_progress')
    const a1 = await total(g1.id, 1), a2 = await total(g2.id, 1)
    assert.ok(a1 > a2)
    assert.deepStrictEqual(s, {playerId: ann.id, name: 'Stat Ann', anonymised: false, gamesPlayed: 3, finishedGames: 2, wins: 1,
        averageScore: Math.round((a1 + a2) / 2 * 10) / 10, best: {gameId: g1.id, score: a1}, worst: {gameId: g2.id, score: a2}})
    const list = (await get('/player-stats')).body
    assert.deepStrictEqual(list.map(p => p.name), ['Stat Ann', 'Stat Ben', 'Stat Cat']) // most games first
    assert.deepStrictEqual(list.map(p => [p.gamesPlayed, p.finishedGames, p.wins]), [[3, 2, 1], [2, 1, 0], [1, 1, 1]])
    assert.strictEqual((await get('/players/99999/stats')).status, 404)
    assert.strictEqual((await get('/players/abc/stats')).status, 400)

    // a tie for first is a win for each
    const dan = await newPlayer('Stat Dan'), eve = await newPlayer('Stat Eve')
    const tie = await newGame(dan, eve)
    // Cards go 1..26 up and 25..1 back down: an odd count goes to seat 1 on the way up and to seat 2 on the way down,
    // an even count is split, so both end on the same total.
    for (const r of tie.rounds) {
        const up = r.roundNo <= 26
        const tricks = r.cards % 2 === 0 ? [r.cards / 2, r.cards / 2] : up ? [r.cards, 0] : [0, r.cards]
        assert.strictEqual((await put(`/games/${tie.id}/rounds/${r.roundNo}`, round([0, 0], tricks))).status, 200)
    }
    assert.strictEqual(await total(tie.id, 1), await total(tie.id, 2))
    assert.deepStrictEqual([(await get(`/players/${dan.id}/stats`)).body.wins, (await get(`/players/${eve.id}/stats`)).body.wins], [1, 1])
})

test('edit a round: whole-round write with the live-play rules, nothing saved when a rule fails', {skip: !hasDb}, async () => {
    const [a, b] = [await newPlayer('Edit Ann'), await newPlayer('Edit Ben')]
    const g = await newGame(a, b) // round 1: 1 card; round 2: 2 cards
    const url = n => `/games/${g.id}/rounds/${n}`
    const before = async () => JSON.stringify((await get(`/games/${g.id}`)).body.rounds)
    const snapshot = await before()
    for (const [body, status] of [
        [round([1, 0], [1, 1]), 400],            // tricks add up to 2, there is 1 card
        [round([0, 0], [0, 0]), 400],            // tricks add up to 0
        [round([1, 0], [2, -1]), 400],           // negative
        [round([2, 0], [1, 0]), 400],            // a call above the cards dealt
        [round([0, 0], [1.5, 0]), 400],          // not a whole number
        [round([1, 0], ['x', 0]), 400],          // not a number
        [round([0, 1], [1, 0]).entries.slice(1) && {entries: round([0, 1], [1, 0]).entries.slice(1)}, 400], // missing a seat
        [{entries: [{seat: 1, calls: 0, tricks: 1}, {seat: 1, calls: 0, tricks: 0}]}, 400], // a seat twice
        [{entries: [{seat: 1, calls: 0, tricks: 1}, {seat: 3, calls: 0, tricks: 0}]}, 400], // a seat that is not there
        [{}, 400], [{entries: 'no'}, 400],
    ]) {
        const res = await put(url(1), body)
        assert.strictEqual(res.status, status, JSON.stringify(body) + ' ' + JSON.stringify(res.body))
    }
    // the dealer's restriction: calls adding up to the cards is refused (1 card: calls 1 + 0)
    const refused = await put(url(1), round([1, 0], [1, 0]))
    assert.strictEqual(refused.status, 400)
    assert.match(refused.body.msg, /calls add up to 1/)
    assert.strictEqual(await before(), snapshot) // nothing saved by any refusal
    assert.strictEqual((await put(`/games/${g.id}/rounds/99`, round([0, 0], [1, 0]))).status, 404)
    assert.strictEqual((await put(`/games/99999/rounds/1`, round([0, 0], [1, 0]))).status, 404)
    assert.strictEqual((await put(url(2), round([0, 0], [1, 1]))).status, 400) // round 2 before round 1 started: not in order

    const ok = await put(url(1), round([0, 0], [1, 0]))
    assert.strictEqual(ok.status, 200)
    assert.deepStrictEqual(ok.body.rounds[0].entries.map(e => [e.calls, e.tricks, e.score]), [[0, 1, 2], [0, 0, 10]])
    assert.deepStrictEqual(ok.body.players.map(p => p.totalScore), [2, 10])
    // correct it again: same round, new numbers; scores re-worked
    const again = await put(url(1), round([0, 0], [0, 1]))
    assert.deepStrictEqual(again.body.rounds[0].entries.map(e => e.score), [10, 2]) // seat 1 called 0 took 0; seat 2 called 0 took 1
    // numbers may be left out while a round is half entered; the rules only judge what is complete
    const half = await put(url(2), {entries: [{seat: 1, calls: 1, tricks: null}, {seat: 2, calls: null, tricks: null}]})
    assert.strictEqual(half.status, 200)
    assert.deepStrictEqual(half.body.rounds[1].entries.map(e => [e.calls, e.tricks, e.score]), [[1, null, null], [null, null, null]])
    assert.strictEqual(half.body.status, 'in_progress')
})

test('a finished game can be corrected: totals and winner follow, a cleared round makes it unfinished and resumable', {skip: !hasDb}, async () => {
    const [a, b] = [await newPlayer('Fix Ann'), await newPlayer('Fix Ben')]
    const g = await newGame(a, b)
    await play(g, g.rounds.length, 1)
    await newGame(await newPlayer('Other One'), await newPlayer('Other Two')) // some other game is now in progress
    let game = (await get(`/games/${g.id}`)).body
    assert.strictEqual(game.status, 'finished')
    assert.ok(game.players[0].totalScore > game.players[1].totalScore) // Ann wins
    // Correct the finished game: every trick of every round goes to Ben instead
    for (const r of game.rounds) {
        assert.strictEqual((await put(`/games/${g.id}/rounds/${r.roundNo}`, round([0, 0], [0, r.cards]))).status, 200)
    }
    game = (await get(`/games/${g.id}`)).body
    assert.strictEqual(game.status, 'finished')
    assert.ok(game.players[1].totalScore > game.players[0].totalScore) // Ben wins now
    assert.deepStrictEqual((await get(`/players/${b.id}/stats`)).body.wins, 1)
    assert.strictEqual((await get(`/players/${a.id}/stats`)).body.wins, 0) // Ann's win is gone

    // clear a round in the middle: a gap, the game is no longer finished (abandoned while another game is in progress)
    const cleared = await env.request('DELETE', `/games/${g.id}/rounds/10`)
    assert.strictEqual(cleared.status, 200)
    assert.strictEqual(cleared.body.status, 'abandoned')
    assert.strictEqual(cleared.body.finishedAt, null)
    assert.deepStrictEqual(cleared.body.rounds[9].entries.map(e => [e.calls, e.tricks, e.score]), [[null, null, null], [null, null, null]])
    assert.strictEqual((await get('/games?status=finished')).body.games.some(x => x.id === g.id), false)
    assert.strictEqual((await get(`/players/${a.id}/stats`)).body.finishedGames, 0) // stats count finished games only
    assert.strictEqual((await env.request('DELETE', `/games/${g.id}/rounds/10`)).status, 200) // clearing a cleared round is harmless
    assert.strictEqual((await env.request('DELETE', `/games/${g.id}/rounds/999`)).status, 404)
    // filling the gap again finishes it
    const filled = await put(`/games/${g.id}/rounds/10`, round([0, 0], [0, game.rounds[9].cards]))
    assert.strictEqual(filled.body.status, 'finished')
    assert.ok(filled.body.finishedAt)
})

test('seat correction points a seat at another existing player', {skip: !hasDb}, async () => {
    const [a, b, c] = [await newPlayer('Seat Ann'), await newPlayer('Seat Ben'), await newPlayer('Seat Cat')]
    const g = await newGame(a, b)
    const url = seat => `/games/${g.id}/seats/${seat}`
    const res = await put(url(2), {playerId: c.id})
    assert.strictEqual(res.status, 200)
    assert.deepStrictEqual(res.body.players.map(p => [p.playerId, p.name, p.nameInGame]), [[a.id, 'Seat Ann', 'Seat Ann'], [c.id, 'Seat Cat', 'Seat Cat']])
    assert.strictEqual((await put(url(2), {playerId: a.id})).status, 409)    // already in this game
    assert.strictEqual((await put(url(2), {playerId: c.id})).status, 200)    // same player again: fine
    assert.strictEqual((await put(url(2), {playerId: 99999})).status, 400)
    assert.strictEqual((await put(url(2), {})).status, 400)
    assert.strictEqual((await put(url(3), {playerId: b.id})).status, 404)
    assert.strictEqual((await put(url(9), {playerId: b.id})).status, 400)
    assert.strictEqual((await put('/games/99999/seats/1', {playerId: b.id})).status, 404)
})

test('delete game: everything of it goes in one transaction, a game in play is refused, a failure rolls back', {skip: !hasDb}, async () => {
    const [a, b] = [await newPlayer('Del Ann'), await newPlayer('Del Ben')]
    const g = await newGame(a, b); await play(g, 5)
    const live = await newGame(a, b) // g is abandoned now, live is in progress
    await play(live, 2)
    assert.strictEqual((await env.request('DELETE', `/games/${live.id}`)).status, 409)
    assert.strictEqual((await get(`/games/${live.id}`)).status, 200)
    assert.strictEqual((await env.request('DELETE', '/games/99999')).status, 404)
    assert.strictEqual((await env.request('DELETE', '/games/abc')).status, 400)

    // a failure part-way through (a foreign key from another table) rolls everything back
    await q('CREATE TABLE blocker (game_id INT REFERENCES games (id))')
    await q('INSERT INTO blocker VALUES ($1)', [g.id])
    const [games0, rounds0, entries0, seats0] = await Promise.all(['games', 'rounds', 'round_entries', 'game_players'].map(count))
    const failed = await env.request('DELETE', `/games/${g.id}`)
    assert.strictEqual(failed.status, 500)
    assert.deepStrictEqual(await Promise.all(['games', 'rounds', 'round_entries', 'game_players'].map(count)), [games0, rounds0, entries0, seats0])
    await q('DROP TABLE blocker')

    const entriesOfG = (await q('SELECT count(*)::int AS n FROM round_entries WHERE game_id = $1', [g.id])).rows[0].n
    assert.strictEqual(entriesOfG, 10)
    const res = await env.request('DELETE', `/games/${g.id}`)
    assert.deepStrictEqual(res, {status: 200, body: {deleted: true, gameId: g.id}})
    assert.strictEqual((await get(`/games/${g.id}`)).status, 404)
    for (const t of ['round_entries', 'rounds', 'game_players']) {
        assert.strictEqual((await q(`SELECT count(*)::int AS n FROM ${t} WHERE game_id = $1`, [g.id])).rows[0].n, 0, t)
    }
    assert.strictEqual((await get('/games')).body.games.some(x => x.id === g.id), false)
    assert.strictEqual((await get(`/players/${a.id}/games`)).body.games.some(x => x.id === g.id), false)
    assert.strictEqual((await get(`/games/${live.id}`)).body.rounds.length, live.rounds.length) // the other game is untouched
    assert.strictEqual((await get(`/players/${a.id}`)).body.gamesPlayed, 1)
})

test('anonymise: the name goes everywhere, games and scores stay, the name can be used again', {skip: !hasDb}, async () => {
    const [a, b] = [await newPlayer('Ann Secret'), await newPlayer('Ben Keeper')]
    const g = await newGame(a, b); await play(g, 4)
    const scores = (await get(`/games/${g.id}`)).body.players.map(p => p.totalScore)
    const res = await post(`/players/${a.id}/anonymise`)
    assert.deepStrictEqual(res, {status: 200, body: {id: a.id, name: `Former player ${a.id}`, gamesKept: 1}})
    assert.strictEqual((await get(`/players/${a.id}`)).body.name, `Former player ${a.id}`)
    const detail = (await get(`/games/${g.id}`)).body
    assert.deepStrictEqual(detail.players.map(p => [p.name, p.nameInGame]), [[`Former player ${a.id}`, `Former player ${a.id}`], ['Ben Keeper', 'Ben Keeper']])
    assert.deepStrictEqual(detail.players.map(p => p.totalScore), scores)
    assert.strictEqual((await get('/games')).body.games.find(x => x.id === g.id).players[0].name, `Former player ${a.id}`)
    assert.ok(!JSON.stringify((await get('/players')).body).includes('Ann Secret'))
    assert.strictEqual((await get(`/players/${a.id}/stats`)).body.anonymised, true)
    assert.strictEqual((await post(`/players/${a.id}/anonymise`)).status, 409) // already
    assert.strictEqual((await post('/players/99999/anonymise')).status, 404)
    // the freed name makes a new, different player
    const again = await post('/players', {name: 'ann secret'})
    assert.strictEqual(again.status, 201)
    assert.notStrictEqual(again.body.id, a.id)
})

test('delete player: needs the number of games it will delete, deletes them for everybody, leaves nothing pointing at them', {skip: !hasDb}, async () => {
    const [a, b, c] = [await newPlayer('Gone Ann'), await newPlayer('Gone Ben'), await newPlayer('Gone Cat')]
    const g1 = await newGame(a, b); await play(g1, 3)
    const g2 = await newGame(a, c); await play(g2, 3)
    const g3 = await newGame(b, c); await play(g3, 3) // not Ann's
    const live = await newGame(b, c)                  // g3 is abandoned, `live` is in progress
    assert.deepStrictEqual((await get(`/players/${a.id}/delete-impact`)).body, {playerId: a.id, games: 2, inProgress: false})
    assert.deepStrictEqual((await get(`/players/${b.id}/delete-impact`)).body, {playerId: b.id, games: 3, inProgress: true})

    assert.strictEqual((await env.request('DELETE', `/players/${a.id}`)).status, 409) // no confirmation
    assert.strictEqual((await env.request('DELETE', `/players/${a.id}?confirmGames=1`)).status, 409) // a stale number
    assert.strictEqual((await env.request('DELETE', `/players/${a.id}?confirmGames=abc`)).status, 400)
    assert.strictEqual((await env.request('DELETE', `/players/${b.id}?confirmGames=3`)).status, 409) // in the game being played
    assert.strictEqual((await env.request('DELETE', '/players/99999')).status, 404)
    assert.strictEqual((await get(`/players/${a.id}`)).status, 200)
    assert.strictEqual((await get(`/games/${g1.id}`)).status, 200)

    // a failure part-way rolls back: the player and all their games are still there
    await q('CREATE TABLE blocker (player_id INT REFERENCES players (id))')
    await q('INSERT INTO blocker VALUES ($1)', [a.id])
    const counts = () => Promise.all(['players', 'games', 'rounds', 'round_entries', 'game_players'].map(count))
    const before = await counts()
    assert.strictEqual((await env.request('DELETE', `/players/${a.id}?confirmGames=2`)).status, 500)
    assert.deepStrictEqual(await counts(), before)
    await q('DROP TABLE blocker')

    const res = await env.request('DELETE', `/players/${a.id}?confirmGames=2`)
    assert.deepStrictEqual(res, {status: 200, body: {deleted: true, playerId: a.id, gamesDeleted: 2}})
    assert.strictEqual((await get(`/players/${a.id}`)).status, 404)
    for (const id of [g1.id, g2.id]) assert.strictEqual((await get(`/games/${id}`)).status, 404)
    assert.strictEqual((await get(`/games/${g3.id}`)).status, 200)       // other people's games stay
    assert.strictEqual((await get(`/players/${b.id}`)).body.gamesPlayed, 2) // Ben lost the game he shared with Ann
    // nothing points at a deleted row
    const orphans = await q(`SELECT
        (SELECT count(*)::int FROM game_players gp WHERE NOT EXISTS (SELECT 1 FROM players p WHERE p.id = gp.player_id) OR NOT EXISTS (SELECT 1 FROM games g WHERE g.id = gp.game_id)) AS seats,
        (SELECT count(*)::int FROM rounds r WHERE NOT EXISTS (SELECT 1 FROM games g WHERE g.id = r.game_id)) AS rounds,
        (SELECT count(*)::int FROM round_entries e WHERE NOT EXISTS (SELECT 1 FROM rounds r WHERE r.game_id = e.game_id AND r.round_no = e.round_no)) AS entries`)
    assert.deepStrictEqual(orphans.rows[0], {seats: 0, rounds: 0, entries: 0})
    // the freed name can be used again, and a player without games needs no confirmation
    const again = await post('/players', {name: 'gone ann'})
    assert.strictEqual(again.status, 201)
    assert.deepStrictEqual((await env.request('DELETE', `/players/${again.body.id}`)).body, {deleted: true, playerId: again.body.id, gamesDeleted: 0})
    assert.strictEqual((await get(`/games/${live.id}`)).status, 200)
})

test('abandon: only a game being played, and it can then be deleted', {skip: !hasDb}, async () => {
    const [a, b] = [await newPlayer('Aband Ann'), await newPlayer('Aband Ben')]
    const g = await newGame(a, b); await play(g, 2)
    assert.strictEqual((await env.request('DELETE', `/games/${g.id}`)).status, 409)
    const res = await post(`/games/${g.id}/abandon`)
    assert.strictEqual(res.status, 200)
    assert.strictEqual(res.body.status, 'abandoned')
    assert.strictEqual((await post(`/games/${g.id}/abandon`)).status, 409) // no longer being played
    assert.strictEqual((await post('/games/99999/abandon')).status, 404)
    assert.strictEqual((await post('/games/abc/abandon')).status, 400)
    assert.strictEqual((await get(`/games/${g.id}`)).body.rounds[0].entries[0].calls, 0) // nothing was lost
    assert.strictEqual((await env.request('DELETE', `/games/${g.id}`)).status, 200)
})

test('delete player waits for a write running on one of their games instead of failing under it', {skip: !hasDb}, async () => {
    const [a, b] = [await newPlayer('Lock Ann'), await newPlayer('Lock Ben')]
    const g = await newGame(a, b); await play(g, 2)
    await newGame(await newPlayer('Lock Cat'), await newPlayer('Lock Dan')) // g is no longer in progress
    const holder = await env.db.connect()
    try {
        await holder.query('BEGIN')
        await holder.query('SELECT id FROM games WHERE id = $1 FOR UPDATE', [g.id]) // an edit is running on the game
        let settled = false
        const deleting = env.request('DELETE', `/players/${a.id}?confirmGames=1`).then(r => { settled = true; return r })
        await new Promise(r => setTimeout(r, 400))
        assert.strictEqual(settled, false) // it is waiting for the game, not racing it
        await holder.query('INSERT INTO round_entries (game_id, round_no, seat, calls, tricks, score) VALUES ($1, 3, 1, 0, 0, 10)', [g.id])
        await holder.query('COMMIT')
        const res = await deleting
        assert.strictEqual(res.status, 200, JSON.stringify(res.body))
        assert.strictEqual((await q('SELECT count(*)::int AS n FROM round_entries WHERE game_id = $1', [g.id])).rows[0].n, 0)
    } finally {
        await holder.query('ROLLBACK').catch(() => {})
        holder.release()
    }
})
