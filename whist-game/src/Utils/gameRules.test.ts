import {checkCall, checkTrick, forbiddenCall, othersOf, requiredTricks, roundIssues} from './gameRules';

describe('calls', () => {
    test('the last player may not make the calls add up to the cards', () => {
        expect(forbiddenCall(5, [1, 2, 0, 1, 0])).toBe(1)
        expect(checkCall(5, [1, 2, 0, 1, 0], 1).ok).toBe(false)
        expect(checkCall(5, [1, 2, 0, 1, 0], 2).ok).toBe(true)
    })
    test('nothing is forbidden while somebody has still to call', () => {
        expect(forbiddenCall(5, [1, 2, null, 1, 0])).toBeNull()
        expect(checkCall(5, [1, 2, undefined, 1, 0], 1).ok).toBe(true)
    })
    test('a total already above the cards forbids nothing', () => {
        expect(forbiddenCall(3, [2, 2, 1])).toBeNull()
        expect(checkCall(3, [2, 2, 1], 0).ok).toBe(true)
    })
    test('the sum is a number sum, not a string join', () => {
        // the old bug: the stepper value came in as a string, so 3 + "2" was "32"
        expect(checkCall(5, [1, 1, 1], 2).ok).toBe(false)
    })
    test('a call has to be between 0 and the cards', () => {
        expect(checkCall(3, [], 4).ok).toBe(false)
        expect(checkCall(3, [], -1).ok).toBe(false)
        expect(checkCall(3, [], 3).ok).toBe(true)
    })
})

describe('whole numbers only', () => {
    test('NaN and fractions are turned away', () => {
        expect(checkCall(5, [], NaN).ok).toBe(false)
        expect(checkCall(5, [], 1.5).ok).toBe(false)
        expect(checkTrick(5, [], NaN).ok).toBe(false)
        expect(checkTrick(5, [], 2.5, 2).ok).toBe(false)
    })
})

describe('correcting a finished round', () => {
    // 5 cards, tricks [2,1,0,1,1] are all in: players 1 and 2 are the wrong way round
    test('a filled cell can be changed even though the others are complete', () => {
        const others = [1, 0, 1, 1]
        expect(requiredTricks(5, others)).toBe(2)
        expect(checkTrick(5, others, 1, 2).ok).toBe(true)
        expect(checkTrick(5, [2, 0, 1, 1], 2, 1).ok).toBe(true)
    })
    test('a filled cell is still held to the range', () => {
        expect(checkTrick(5, [1, 0, 1, 1], 6, 2).ok).toBe(false)
        expect(checkTrick(5, [1, 0, 1, 1], -1, 2).ok).toBe(false)
    })
    test('the cell that completes a round (empty until now) must still make the tricks add up', () => {
        const others = [1, 0, 1, 1]
        expect(checkTrick(5, others, 1, null).ok).toBe(false)
        expect(checkTrick(5, others, 1, undefined).ok).toBe(false)
        expect(checkTrick(5, others, 2, null).ok).toBe(true)
    })
    test('the flag reads correctly for a one-card round', () => {
        expect(roundIssues(1, [0, 0], [1, 1]).tricks).toBe('Tricks add up to 2, but there is 1 card.')
    })
    test('after such an edit the round is flagged until it adds up again', () => {
        expect(roundIssues(5, [1, 1, 1, 1, 0], [1, 1, 0, 1, 1]).tricks).toMatch(/add up to 4/)
        expect(roundIssues(5, [1, 1, 1, 1, 0], [2, 1, 0, 1, 1]).tricks).toBeUndefined()
    })
})

describe('tricks', () => {
    test('the last player must take what is left', () => {
        expect(requiredTricks(5, [1, 2, 0, 1, 0])).toBe(1)
        expect(checkTrick(5, [1, 2, 0, 1, 0], 1).ok).toBe(true)
        const wrong = checkTrick(5, [1, 2, 0, 1, 0], 2)
        expect(wrong.ok).toBe(false)
        expect(wrong.hint).toBe(1)
    })
    test('too many tricks are refused before the last player', () => {
        expect(checkTrick(5, [3, 2, null], 1).ok).toBe(false)
        expect(checkTrick(5, [3, 1, null], 1).ok).toBe(true)
    })
    test('when the others already took more than the cards nothing fits', () => {
        const result = checkTrick(3, [2, 2, 1], 0)
        expect(result.ok).toBe(false)
        expect(result.hint).toBeUndefined()
    })
})

describe('othersOf', () => {
    test('takes everybody except the player, treating blanks as missing', () => {
        const row = {roundno: 1, player1: 2, player2: null, player3: 1}
        expect(othersOf(row, 'player1', 3)).toEqual([null, 1])
        expect(othersOf(undefined, 'player2', 3)).toEqual([null, null])
    })
})

describe('roundIssues', () => {
    test('flags only rounds that are complete and wrong', () => {
        expect(roundIssues(5, [1, 2, 2], [])).toEqual({calls: 'Calls add up to 5, the number of cards.'})
        expect(roundIssues(5, [1, 2, null], [1, 1, null])).toEqual({})
        expect(roundIssues(5, [1, 2, 1], [2, 2, 2]).tricks).toBe('Tricks add up to 6, but there are 5 cards.')
        expect(roundIssues(5, [1, 2, 1], [2, 2, 1])).toEqual({})
        expect(roundIssues(undefined, [1], [1])).toEqual({})
    })
})
