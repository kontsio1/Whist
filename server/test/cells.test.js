const test = require('node:test')
const assert = require('node:assert')
const {createCellWriter} = require('../cells')

// Fake db: keeps rows in memory so we can see what the queries do.
const fakeDb = () => {
    const rows = new Map()
    const db = {active: 0, maxActive: 0, inserts: []}
    db.rows = rows
    db.query = async (sql, params) => {
        db.active++
        db.maxActive = Math.max(db.maxActive, db.active)
        await new Promise(resolve => setTimeout(resolve, 2))
        db.active--
        if (/^SELECT roundno/.test(sql)) {
            const last = Math.max(0, ...rows.keys())
            return {rows: last ? [{roundno: last}] : []}
        }
        const [roundno, value] = params
        const col = /\(roundno, "?(player\d)"?\)/.exec(sql)[1]
        db.inserts.push({sql, params})
        rows.set(roundno, {...(rows.get(roundno) || {}), [col]: value})
        return {rows: []}
    }
    return db
}

test('first write must be round 1, the next round must follow on', async () => {
    const db = fakeDb()
    const write = createCellWriter(db, 'roundsCalls')
    await assert.rejects(write({roundNo: 2, player1: 1}), {status: 400, msg: 'Not a valid round'})
    await write({roundNo: 1, player1: 1})
    await assert.rejects(write({roundNo: 3, player1: 1}), {status: 400})
    await write({roundNo: 2, player1: 4})
    assert.deepStrictEqual([...db.rows.entries()], [[1, {player1: 1}], [2, {player1: 4}]])
})

test('writing the same cell again updates it (old round)', async () => {
    const db = fakeDb()
    const write = createCellWriter(db, 'roundsTricks')
    await write({roundNo: 1, player2: 3})
    await write({roundNo: 1, player2: 5})
    assert.deepStrictEqual(db.rows.get(1), {player2: 5})
    assert.match(db.inserts[0].sql, /ON CONFLICT \(roundno\) DO UPDATE/)
})

test('many simultaneous first-round writes make one row, one at a time', async () => {
    const db = fakeDb()
    const write = createCellWriter(db, 'roundsCalls')
    await Promise.all([1, 2, 3, 4].flatMap(p => [write({roundNo: 1, ['player' + p]: p}), write({roundNo: 1, ['player' + p]: p})]))
    assert.strictEqual(db.rows.size, 1)
    assert.deepStrictEqual(db.rows.get(1), {player1: 1, player2: 2, player3: 3, player4: 4})
    assert.strictEqual(db.maxActive, 1)
})

test('strings of digits still work, as they did before validation was added', async () => {
    const db = fakeDb()
    const write = createCellWriter(db, 'roundsCalls')
    await write({roundNo: '1', player1: '3'})
    assert.deepStrictEqual(db.rows.get(1), {player1: 3})
    assert.deepStrictEqual(db.inserts[0].params, [1, 3])
})

test('bad input is answered with a 400 and never reaches the database', async () => {
    const db = fakeDb()
    const write = createCellWriter(db, 'roundsCalls')
    for (const bad of [
        {roundNo: 1, player9: 1},
        {roundNo: 1, 'player1; DROP TABLE users': 1},
        {roundNo: '1; DROP TABLE users', player1: 1},
        {roundNo: 0, player1: 1},
        {roundNo: 1, player1: 'x'},
        {roundNo: 1, player1: -2},
        {roundNo: 1, player1: 1.5},
        {roundNo: 1, player1: '1.5'},
        {roundNo: 1, player1: '-1'},
        {roundNo: 1, player1: ''},
        {roundNo: 1},
        undefined,
    ]) {
        await assert.rejects(write(bad), {status: 400}, JSON.stringify(bad))
    }
    assert.strictEqual(db.inserts.length, 0)
})

test('a database failure rejects only that caller and later writes still work', async () => {
    const db = fakeDb()
    const realQuery = db.query
    let fail = true
    db.query = async (...args) => { if (fail && /INSERT/.test(args[0])) { fail = false; throw new Error('db down') } return realQuery(...args) }
    const write = createCellWriter(db, 'roundsCalls')
    const results = await Promise.allSettled([write({roundNo: 1, player1: 1}), write({roundNo: 1, player2: 2})])
    assert.deepStrictEqual(results.map(r => r.status), ['rejected', 'fulfilled'])
    assert.deepStrictEqual(db.rows.get(1), {player2: 2})
})
