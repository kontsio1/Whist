const test = require('node:test')
const assert = require('node:assert')
const {buildScoreRows, calculateRowScores, createScoreUpdater, scoreUpsert} = require('../scores')

// Hand-worked: round 1 calls 1/0/null, tricks 1/2/0 -> 12, 4, null ; round 2 calls 2/1/1, tricks 0/1/1 -> 0, 12, 12
const calls = [{roundno: 1, player1: 1, player2: 0, player3: null}, {roundno: 2, player1: 2, player2: 1, player3: 1}]
const tricks = [{roundno: 1, player1: 1, player2: 2, player3: 0}, {roundno: 2, player1: 0, player2: 1, player3: 1}]

test('score rows: 2 per trick, +10 for an exact call, null while a call is missing', () => {
    assert.deepStrictEqual(buildScoreRows(calls, tricks), [
        {roundno: 1, player1: 12, player2: 4, player3: null},
        {roundno: 2, player1: 0, player2: 12, player3: 12},
    ])
    assert.deepStrictEqual(calculateRowScores(7, {roundno: 7, player1: 0}, {roundno: 7, player1: 0}), {roundno: 7, player1: 10})
})

test('rounds are matched by number, and a round without calls or without tricks gets no score row', () => {
    assert.deepStrictEqual(buildScoreRows([calls[1]], tricks), [{roundno: 2, player1: 0, player2: 12, player3: 12}])
    assert.deepStrictEqual(buildScoreRows(calls, [tricks[0]]), [{roundno: 1, player1: 12, player2: 4, player3: null}])
    assert.deepStrictEqual(buildScoreRows([], tricks), [])
})

test('the score write is an upsert with parameters, so a round is never inserted twice', () => {
    const sql = scoreUpsert(['player1', 'player2'])
    assert.match(sql, /INSERT INTO roundsscores \(roundno, player1, player2\)/)
    assert.match(sql, /VALUES \(\$1, \$2, \$3\)/)
    assert.match(sql, /ON CONFLICT \(roundno\) DO UPDATE SET player1 = EXCLUDED\.player1, player2 = EXCLUDED\.player2/)
})

// A fake database that answers the two reads and records every write and how many runs overlap.
const fakeDb = ({failOnWrite = false} = {}) => {
    const db = {writes: [], active: 0, maxActive: 0, reads: 0}
    db.query = async (sql, params) => {
        if (/FROM roundsTricks/.test(sql)) { db.active++; db.maxActive = Math.max(db.maxActive, db.active); db.reads++ }
        await new Promise(resolve => setTimeout(resolve, 2))
        if (/FROM roundsTricks/.test(sql)) return {rows: tricks}
        if (/FROM roundsCalls/.test(sql)) return {rows: calls}
        if (failOnWrite) { db.active--; throw new Error('duplicate key') }
        db.writes.push(params)
        if (db.writes.length % 2 === 0) db.active-- // two rounds written = one run finished
        return {rows: []}
    }
    return db
}

test('many simultaneous score updates run one at a time and write every round', async () => {
    const db = fakeDb()
    const updateScores = createScoreUpdater(db)
    await Promise.all(Array.from({length: 8}, () => updateScores()))
    assert.strictEqual(db.maxActive, 1)
    assert.strictEqual(db.reads, 8)
    assert.strictEqual(db.writes.length, 16)
    assert.deepStrictEqual(db.writes[0], [1, 12, 4, null])
    assert.deepStrictEqual(db.writes[1], [2, 0, 12, 12])
})

test('a failing score write rejects its caller (no unhandled rejection) and later updates still work', async () => {
    const unhandled = []
    const listener = reason => unhandled.push(reason)
    process.on('unhandledRejection', listener)
    const broken = createScoreUpdater(fakeDb({failOnWrite: true}))
    const results = await Promise.allSettled([broken(), broken(), broken()])
    await new Promise(resolve => setTimeout(resolve, 20)) // let any stray rejection surface
    process.off('unhandledRejection', listener)
    assert.deepStrictEqual(results.map(r => r.status), ['rejected', 'rejected', 'rejected'])
    assert.match(String(results[0].reason), /duplicate key/)
    assert.deepStrictEqual(unhandled, [])
})
