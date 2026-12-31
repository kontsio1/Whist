const test = require('node:test')
const assert = require('node:assert')
const {nameKey, cleanName, parseId, parseEntryBody, entryScore, planRounds, validName} = require('../rules')

test('names that differ only in case or spaces are one person', () => {
    assert.strictEqual(nameKey('Ann'), nameKey(' ann  '))
    assert.strictEqual(nameKey('Anna  Maria'), nameKey('anna maria'))
    assert.notStrictEqual(nameKey('Ann'), nameKey('Anne'))
    assert.strictEqual(cleanName('  Ann   Lee '), 'Ann Lee') // spelling kept, spaces tidied
})

test('player names: blank, missing and very long names are a 400', () => {
    for (const bad of ['', '   ', undefined, null, 5, {}, 'x'.repeat(81)]) {
        assert.throws(() => validName(bad), {status: 400}, String(bad))
    }
    assert.strictEqual(validName('Ann'), 'Ann')
})

test('ids from a URL: digits only, 1 to the largest INT', () => {
    assert.strictEqual(parseId('12'), 12)
    for (const bad of ['0', '-1', '1.5', 'abc', '1; DROP TABLE games', '', '99999999999', undefined, {}, ' ']) {
        assert.throws(() => parseId(bad, 'game id'), {status: 400, msg: 'Not a valid game id'}, String(bad))
    }
})

test('entry body: roundNo plus exactly one playerN, values are whole numbers (digit strings are accepted)', () => {
    assert.deepStrictEqual(parseEntryBody({roundNo: 3, player2: 4}), {roundNo: 3, seat: 2, value: 4})
    assert.deepStrictEqual(parseEntryBody({player6: '0', roundNo: '12'}), {roundNo: 12, seat: 6, value: 0})
    for (const bad of [undefined, null, [], {}, {roundNo: 1}, {roundNo: 1, player7: 1}, {roundNo: 1, player0: 1},
        {roundNo: 1, player1: 1, player2: 1}, {roundNo: 0, player1: 1}, {roundNo: 1.5, player1: 1},
        {roundNo: '1;x', player1: 1}, {roundNo: 1, player1: -1}, {roundNo: 1, player1: 1001}, {roundNo: 1, player1: 2147483647}, {roundNo: 1, player1: 'x'}, {roundNo: 1, player1: null}]) {
        assert.throws(() => parseEntryBody(bad), {status: 400}, JSON.stringify(bad))
    }
})

test('score: 2 per trick, +10 for an exact call, null while either is missing', () => {
    assert.strictEqual(entryScore(1, 1), 12)
    assert.strictEqual(entryScore(0, 1), 2)
    assert.strictEqual(entryScore(0, 0), 10)
    assert.strictEqual(entryScore(2, 0), 0)
    assert.strictEqual(entryScore(null, 3), null)
    assert.strictEqual(entryScore(3, null), null)
    assert.strictEqual(entryScore(undefined, undefined), null)
})

// The old dealer-table code, kept here as the reference the new plan must match.
function oldPlan(users, startingDealer) {
    const total = Math.floor(2 * 52 / users)
    const cards = []
    for (let i = 1; i <= total; i++) cards.push(i <= Math.floor(total / 2) ? i : total - i)
    cards.pop()
    let current = startingDealer - 1
    const dealers = cards.map(() => {
        if (current <= users - 1) { current += 1; return current }
        current -= users - 1
        return current
    })
    return cards.map((c, i) => ({roundNo: i + 1, cards: c, dealerSeat: dealers[i]}))
}

test('the round plan matches what the old dealer table held, for every player count and first dealer', () => {
    for (let n = 1; n <= 6; n++) {
        for (let first = 1; first <= n; first++) {
            assert.deepStrictEqual(planRounds(n, first), oldPlan(n, first), `${n} players, first dealer ${first}`)
        }
    }
    const four = planRounds(4)
    assert.strictEqual(four.length, 25)
    assert.deepStrictEqual(four.slice(0, 3).map(r => r.cards), [1, 2, 3])
    assert.strictEqual(four[12].cards, 13)
    assert.strictEqual(four[24].cards, 1)
    assert.deepStrictEqual(four.slice(0, 5).map(r => r.dealerSeat), [1, 2, 3, 4, 1])
})
