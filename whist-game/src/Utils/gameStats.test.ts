import {
    bestAndWorst, buildRounds, callBias, callBreakdown, cumulativeScores, currentStreak, hitRateByHandSize, longestStreak,
    scoreFor
} from "./gameStats";

// A small known game, worked out by hand. player1 (rounds: call/tricks -> score):
//  1: 1/1 hit 12   2: 1/0 miss 0   3: 2/2 hit 14   4: 0/1 miss 2   5: 2/2 hit 14   6: 1/1 hit 12
//  7: call 3, tricks not entered yet -> not a finished round
// player2: 0/0 hit 10, 2/1 miss 2, 1/3 miss 6 (rounds 1-3 only)
const calls = [
    {roundno: 1, player1: 1, player2: 0}, {roundno: 2, player1: 1, player2: 2}, {roundno: 3, player1: 2, player2: 1},
    {roundno: 4, player1: 0, player2: null}, {roundno: 5, player1: 2, player2: null},
    {roundno: 6, player1: 1, player2: null}, {roundno: 7, player1: 3, player2: null},
]
const tricks = [
    {roundno: 1, player1: 1, player2: 0}, {roundno: 2, player1: 0, player2: 1}, {roundno: 3, player1: 2, player2: 3},
    {roundno: 4, player1: 1, player2: null}, {roundno: 5, player1: 2, player2: null},
    {roundno: 6, player1: 1, player2: null},
]
const dealer = [1, 2, 3, 4, 3, 2, 1].map((cards, i) => ({roundno: i + 1, cards}))

const p1 = buildRounds('player1', calls, tricks, dealer)

test('score is 2 per trick plus 10 for an exact call', () => {
    expect(scoreFor(1, 1)).toBe(12)
    expect(scoreFor(1, 0)).toBe(0)
    expect(scoreFor(0, 0)).toBe(10)
    expect(scoreFor(0, 1)).toBe(2)
})

test('only finished rounds are used, with score, hit and hand size', () => {
    expect(p1.map(r => r.round)).toEqual([1, 2, 3, 4, 5, 6])
    expect(p1.map(r => r.score)).toEqual([12, 0, 14, 2, 14, 12])
    expect(p1.map(r => r.hit)).toEqual([true, false, true, false, true, true])
    expect(p1.map(r => r.cards)).toEqual([1, 2, 3, 4, 3, 2])
    expect(buildRounds('player2', calls, tricks, dealer).map(r => r.score)).toEqual([10, 2, 6])
})

test('longest and current streak of correct calls', () => {
    expect(longestStreak(p1)).toEqual({length: 2, startRound: 5, endRound: 6})
    expect(currentStreak(p1)).toBe(2)
    expect(longestStreak([])).toEqual({length: 0, startRound: null, endRound: null})
    expect(currentStreak(p1.slice(0, 4))).toBe(0)
    // a tie goes to the earliest run
    expect(longestStreak(p1.slice(0, 3))).toEqual({length: 1, startRound: 1, endRound: 1})
})

test('call breakdown: how often each call was made and how often it was right', () => {
    expect(callBreakdown(p1)).toEqual([
        {key: 0, count: 1, hits: 0, rate: 0},
        {key: 1, count: 3, hits: 2, rate: 2 / 3},
        {key: 2, count: 2, hits: 2, rate: 1},
    ])
})

test('hit rate by hand size bucket', () => {
    // all of player1's hands in the sample dealer table are small (1-4 cards): 4 hits in 6 rounds
    expect(hitRateByHandSize(p1)).toEqual([{key: 0, count: 6, hits: 4, rate: 4 / 6}])
    // hands of 1, 5, 6, 9, 13, 13 cards for rounds 1-6 (hit, miss, hit, miss, hit, hit)
    const mixed = buildRounds('player1', calls, tricks, [1, 5, 6, 9, 13, 13].map((cards, i) => ({roundno: i + 1, cards})))
    expect(hitRateByHandSize(mixed)).toEqual([
        {key: 0, count: 1, hits: 1, rate: 1},
        {key: 1, count: 2, hits: 1, rate: 0.5},
        {key: 2, count: 3, hits: 2, rate: 2 / 3},
    ])
    expect(hitRateByHandSize(buildRounds('player1', calls, tricks))).toEqual([])
})

test('best and worst round', () => {
    const bw = bestAndWorst(p1)!
    expect(bw.best.round).toBe(3)  // 14 points, earlier than round 5
    expect(bw.worst.round).toBe(2) // 0 points
    expect(bestAndWorst([])).toBeNull()
})

test('over/under calling', () => {
    // round 4 won 1 more than called, round 2 won 1 fewer than called
    expect(callBias(p1)).toEqual({exact: 4, under: 1, over: 1, avgDiff: 0})
    expect(callBias(buildRounds('player2', calls, tricks)))
        .toEqual({exact: 1, under: 1, over: 1, avgDiff: (0 - 1 + 2) / 3})
    expect(callBias([]).avgDiff).toBe(0)
})

test('cumulative score', () => {
    expect(cumulativeScores(p1).map(p => p.total)).toEqual([12, 12, 26, 28, 42, 54])
})

test('works without a dealer table and skips an unfinished round in the middle', () => {
    const noDealer = buildRounds('player1', calls, tricks)
    expect(noDealer.every(r => r.cards === undefined)).toBe(true)
    expect(noDealer).toHaveLength(6)
    const gap = buildRounds('player1', calls, tricks.map(t => t.roundno === 2 ? {...t, player1: null} : t))
    expect(gap.map(r => r.round)).toEqual([1, 3, 4, 5, 6])
    expect(longestStreak(gap).length).toBe(2) // round 1 and 3 bridge the gap, but 4 is a miss
})
