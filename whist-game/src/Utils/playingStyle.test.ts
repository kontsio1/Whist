import {buildRounds} from "./gameStats";
import {lead, playingStyle, shown, tableStyle} from "./playingStyle";

// A known game of 4 players and 12 rounds (hand sizes 1..7..2, 48 cards a player in all). One player's [call, won] per round,
// worked out by hand below.
const CARDS = [1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2]
const KOSTAS = [[1, 1], [0, 0], [2, 1], [2, 2], [2, 3], [2, 2], [3, 2], [2, 2], [3, 1], [1, 1], [1, 2], [1, 1]]
const dealer = CARDS.map((cards, i) => ({roundno: i + 1, cards}))
const rounds = (pairs: number[][], withCards = true) => buildRounds('player1',
    pairs.map(([c], i) => ({roundno: i + 1, player1: c})), pairs.map(([, w], i) => ({roundno: i + 1, player1: w})), withCards ? dealer : [])

test('the five measures of a known game, worked out by hand', () => {
    const s = playingStyle(rounds(KOSTAS), 4)
    // exact in rounds 1,2,4,6,8,10,12 = 7 of 12
    expect(s.onTarget).toBeCloseTo(58.333, 2)
    // called 20 tricks; 20 / (2 x 48 / 4) = 20 / 24 = 83.3 (an equal share, 12 tricks, would be 50)
    expect(s.boldness).toBeCloseTo(83.333, 2)
    // calls of 2 or more: rounds 3,4,5,6,7,8,9 - exact in 4, 6 and 8 = 3 of 7
    expect(s.bigCalls).toBeCloseTo(42.857, 2)
    // rounds after a miss: 4, 6, 8, 10, 12 - all exact = 5 of 5
    expect(s.bounceBack).toBe(100)
    // off by 1,1,1,2,1 = 6 over 12 rounds = 0.5 a round
    expect(s.closeness).toBe(50)
})

test('a player who made every call scores On target 100 (call numbers never made are not counted as zero)', () => {
    const perfect = KOSTAS.map(([, w]) => [w, w])
    const s = playingStyle(rounds(perfect), 4)
    expect(s.onTarget).toBe(100)
    expect(s.closeness).toBe(100)
    expect(s.bigCalls).toBe(100)
    expect(s.boldness).toBeCloseTo(75, 5) // called 18 of an equal share of 24
    expect(s.bounceBack).toBeNull() // never missed
})

test('the table is the average of the players, skipping a measure a player has nothing for', () => {
    const kostas = playingStyle(rounds(KOSTAS), 4)
    const perfect = playingStyle(rounds(KOSTAS.map(([, w]) => [w, w])), 4)
    const table = tableStyle([kostas, perfect])
    expect(table.onTarget).toBeCloseTo((58.3333 + 100) / 2, 2)
    expect(table.boldness).toBeCloseTo((83.3333 + 75) / 2, 2)
    expect(table.bigCalls).toBeCloseTo((42.8571 + 100) / 2, 2)
    expect(table.bounceBack).toBe(100) // only one player has been after a miss
    expect(table.closeness).toBe(75)
})

test('empty cases are null: no calls of 2 or more, no miss yet, no rounds, no hand sizes', () => {
    const small = playingStyle(rounds([[0, 0], [1, 1], [1, 1]]), 4)
    expect(small.bigCalls).toBeNull()
    expect(small.bounceBack).toBeNull()
    expect(small.onTarget).toBe(100)
    const none = playingStyle([], 4)
    expect(Object.values(none).every(v => v === null)).toBe(true)
    expect(tableStyle([none, none]).onTarget).toBeNull()
    expect(playingStyle(rounds(KOSTAS, false), 4).boldness).toBeNull() // no hand sizes known
})

test('the closeness floor is 0, and boldness is capped at 100', () => {
    const wild = playingStyle(rounds([[7, 0], [7, 0]]), 4) // 7 off twice
    expect(wild.closeness).toBe(0)
    expect(wild.boldness).toBe(100) // called 14 of 3 cards: far above an equal share
})

test('shown rounds to whole points and the lead is the difference of the shown numbers', () => {
    expect(shown(58.333)).toBe(58)
    expect(shown(null)).toBeNull()
    expect(lead(58.4, 42.6)).toBe(15) // 58 - 43
    expect(lead(50, 50)).toBe(0)
    expect(lead(null, 50)).toBeNull()
})
