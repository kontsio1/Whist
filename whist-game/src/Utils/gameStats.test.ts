import {
    buildAwards, buildRace, buildRounds, calledWonMatrix, callBreakdown, callGap, chunk, currentStreak, exactCallGrid,
    leadChanges, longestStreak, nearMisses, ordinal, rankPlayers, roundsWhere, scoreFor, summarize, topRounds, worstRound
} from "./gameStats";

// ---------------------------------------------------------------------------------------------------
// Game 1, worked out by hand. player1 (round: call/tricks -> score):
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
const dealer = [1, 2, 3, 4, 3, 2, 1].map((cards, i) => ({roundno: i + 1, cards, dealerplayer: String((i % 2) + 1)}))
const p1 = buildRounds('player1', calls, tricks, dealer)

test('score is 2 per trick plus 10 for an exact call', () => {
    expect(scoreFor(1, 1)).toBe(12)
    expect(scoreFor(1, 0)).toBe(0)
    expect(scoreFor(0, 0)).toBe(10)
    expect(scoreFor(0, 1)).toBe(2)
})

test('only finished rounds are used, with score, hit, hand size and dealer', () => {
    expect(p1.map(r => r.round)).toEqual([1, 2, 3, 4, 5, 6])
    expect(p1.map(r => r.score)).toEqual([12, 0, 14, 2, 14, 12])
    expect(p1.map(r => r.hit)).toEqual([true, false, true, false, true, true])
    expect(p1.map(r => r.cards)).toEqual([1, 2, 3, 4, 3, 2])
    expect(p1.map(r => r.dealt)).toEqual([true, false, true, false, true, false]) // dealer alternates player1, player2
    expect(buildRounds('player2', calls, tricks, dealer).map(r => r.score)).toEqual([10, 2, 6])
})

test('works without a dealer table and skips an unfinished round in the middle', () => {
    const noDealer = buildRounds('player1', calls, tricks)
    expect(noDealer.every(r => r.cards === undefined && r.dealt === undefined)).toBe(true)
    expect(noDealer).toHaveLength(6)
    const gap = buildRounds('player1', calls, tricks.map(t => t.roundno === 2 ? {...t, player1: null} : t))
    expect(gap.map(r => r.round)).toEqual([1, 3, 4, 5, 6])
    expect(longestStreak(gap).length).toBe(2) // rounds 5-6; the gap between 1 and 3 is bridged but 4 is a miss
})

test('longest and current streak of correct calls', () => {
    expect(longestStreak(p1)).toEqual({length: 2, startRound: 5, endRound: 6})
    expect(currentStreak(p1)).toBe(2)
    expect(longestStreak([])).toEqual({length: 0, startRound: null, endRound: null})
    expect(currentStreak(p1.slice(0, 4))).toBe(0)
    expect(longestStreak(p1.slice(0, 3))).toEqual({length: 1, startRound: 1, endRound: 1}) // a tie goes to the earliest run
})

test('near misses and the call gap', () => {
    // player1: round 2 called one too many, round 4 one too few
    expect(nearMisses(p1)).toBe(2)
    expect(callGap(p1)).toBe(0) // (+1, -1) cancel out
    const p2 = buildRounds('player2', calls, tricks)
    expect(nearMisses(p2)).toBe(1)      // 2/1; the 1/3 miss is by two
    expect(callGap(p2)).toBeCloseTo((0 + 1 - 2) / 3)
    expect(callGap([])).toBe(0)
})

test('call breakdown: how often each call was made and how often it was right', () => {
    expect(callBreakdown(p1)).toEqual([
        {key: 0, count: 1, hits: 0, rate: 0},
        {key: 1, count: 3, hits: 2, rate: 2 / 3},
        {key: 2, count: 2, hits: 2, rate: 1},
    ])
})

test('called-vs-won matrix and the rounds behind a square', () => {
    // calls 1,1,2,0,2,1 against tricks 1,0,2,1,2,1
    expect(calledWonMatrix(p1)).toEqual([
        [0, 1, 0],
        [1, 2, 0],
        [0, 0, 2],
    ])
    expect(roundsWhere(p1, 1, 1)).toEqual([1, 6])
    expect(roundsWhere(p1, 2, 2)).toEqual([3, 5])
    expect(roundsWhere(p1, 0, 2)).toEqual([])
    expect(calledWonMatrix([])).toEqual([])
    // player2 called 0, 2, 1 and won 0, 1, 3: three rows (called 0-2), four columns (won 0-3)
    expect(calledWonMatrix(buildRounds('player2', calls, tricks))).toEqual([
        [1, 0, 0, 0],
        [0, 0, 0, 1],
        [0, 1, 0, 0],
    ])
})

test('best and worst rounds', () => {
    expect(topRounds(p1, 2).map(r => r.round)).toEqual([3, 5]) // 14 and 14: the earlier round first
    expect(worstRound(p1)!.round).toBe(2)                         // 0 points
    expect(worstRound([])).toBeNull()
    expect(worstRound(p1.slice(0, 2))).toBeNull()                 // with two rounds both are "best"
    // all equal: the later round counts as the worst, so it is not also listed as best
    const flat = [1, 2, 3].map(round => ({...p1[0], round}))
    expect(topRounds(flat, 2).map(r => r.round)).toEqual([1, 2])
    expect(worstRound(flat)).toBeNull() // ...but a worst round that scored no less than the best is not worth showing
    expect(worstRound([...flat, {...p1[1], round: 4}])!.round).toBe(4)
})

test('summary of a player', () => {
    const s = summarize(p1)
    expect(s).toMatchObject({played: 6, hits: 4, total: 54, nearMisses: 2, gap: 0, currentStreak: 2})
    expect(s.accuracy).toBeCloseTo(4 / 6)
    expect(s.bestScore!.round).toBe(3)
    // a player who has not finished a round: zeros, no NaN
    const none = summarize([])
    expect(none).toMatchObject({played: 0, hits: 0, accuracy: 0, total: 0, nearMisses: 0, gap: 0, best: [], worst: null, bestScore: null, matrix: []})
})

// ---------------------------------------------------------------------------------------------------
// Game 2, worked out by hand: three players (A, B, C), four rounds, dealer A, B, C, A.
//  round (cards)   A call/won -> pts    B call/won -> pts    C call/won -> pts
//  1 (1 card)      1/1 -> 12            0/0 -> 10            1/0 -> 0
//  2 (2 cards)     1/0 -> 0             1/2 -> 4             2/0 -> 0
//  3 (3 cards)     1/1 -> 12            1/1 -> 12            0/1 -> 2
//  4 (2 cards)     0/1 -> 2             1/0 -> 0             0/1 -> 2
// totals A 26, B 26, C 4 (A and B tie); running totals A 12,12,24,26  B 10,14,26,26  C 0,0,2,4
const calls2 = [[1, 0, 1], [1, 1, 2], [1, 1, 0], [0, 1, 0]].map((row, i) => ({roundno: i + 1, player1: row[0], player2: row[1], player3: row[2]}))
const tricks2 = [[1, 0, 0], [0, 2, 0], [1, 1, 1], [1, 0, 1]].map((row, i) => ({roundno: i + 1, player1: row[0], player2: row[1], player3: row[2]}))
const dealer2 = [1, 2, 3, 2].map((cards, i) => ({roundno: i + 1, cards, dealerplayer: [1, 2, 3, 1][i]}))
const game = [1, 2, 3].map(n => buildRounds(`player${n}`, calls2, tricks2, dealer2))
const sums = game.map(summarize)

test('game 2 scores, totals and ties in the ranking', () => {
    expect(game.map(rs => rs.map(r => r.score))).toEqual([[12, 0, 12, 2], [10, 4, 12, 0], [0, 0, 2, 2]])
    expect(sums.map(s => s.total)).toEqual([26, 26, 4])
    expect(rankPlayers(sums.map(s => s.total))).toEqual({order: [0, 1, 2], ranks: [1, 1, 3]})
    expect(rankPlayers([5, 9, 7])).toEqual({order: [1, 2, 0], ranks: [3, 1, 2]})
    expect(rankPlayers([3, 3, 3])).toEqual({order: [0, 1, 2], ranks: [1, 1, 1]})
    expect(rankPlayers([])).toEqual({order: [], ranks: []})
    expect(game[0].map(r => r.dealt)).toEqual([true, false, false, true])
})

test('score race: running totals, the points of each round and lead changes', () => {
    const race = buildRace(game)
    expect(race.rounds).toEqual([1, 2, 3, 4])
    expect(race.cards).toEqual([1, 2, 3, 2])
    expect(race.totals).toEqual([[0, 0, 0], [12, 10, 0], [12, 14, 0], [24, 26, 2], [26, 26, 4]])
    expect(race.pts[2]).toEqual([12, 12, 2])
    // A leads after round 1, B takes over after round 2; the tie after round 4 keeps B in front
    expect(leadChanges(race)).toEqual([{index: 2, player: 1}])
    expect(exactCallGrid(game, race)).toEqual([[true, false, true, false], [true, false, true, false], [false, false, false, false]])
})

test('score race with a player who has no finished rounds, and with no rounds at all', () => {
    const race = buildRace([game[0], []])
    expect(race.totals[4]).toEqual([26, 0])
    expect(leadChanges(race)).toEqual([])
    const empty = buildRace([[], []])
    expect(empty).toEqual({rounds: [], cards: [], pts: [], totals: [[0, 0]]})
    expect(leadChanges(empty)).toEqual([])
})

test('score race when a player is a round behind', () => {
    // player 2 has not entered round 2 yet: their total stays put
    const race = buildRace([game[0], game[1].filter(r => r.round !== 2)])
    expect(race.rounds).toEqual([1, 2, 3, 4])
    expect(race.totals.map(row => row[1])).toEqual([0, 10, 10, 22, 22])
})

test('awards: ties share an award and awards nobody earned are left out', () => {
    const awards = buildAwards(sums)
    // streak (best streak is 1) and "plays it safe" (nobody calls low on average) are not earned
    expect(awards.map(a => a.id)).toEqual(['sharpshooter', 'boldest', 'unlucky', 'bestRound'])
    const by = (id: string) => awards.find(a => a.id === id)!
    expect(by('sharpshooter')).toMatchObject({winners: [0, 1], value: 0.5})
    expect(by('boldest')).toMatchObject({winners: [2]})
    expect(by('boldest').value).toBeCloseTo(0.25) // C: (+1 +2 -1 -1) / 4
    expect(by('unlucky')).toMatchObject({winners: [2], value: 3})
    expect(by('bestRound')).toMatchObject({winners: [0, 1], value: 12, round: 1})
})

test('awards: streak and "plays it safe" appear when earned; nothing for an empty game', () => {
    expect(buildAwards(sums.map(s => ({...s, longestStreak: {length: 3, startRound: 1, endRound: 3}}))).map(a => a.id)).toContain('streak')
    expect(buildAwards([{...sums[0], gap: -0.5}, sums[1]]).find(a => a.id === 'safe')).toMatchObject({winners: [0], value: 0.5})
    // a gap too small to show with two decimals earns nothing; a visible one does
    expect(buildAwards([{...sums[0], gap: 0.004}, sums[1]]).map(a => a.id)).not.toContain('boldest')
    expect(buildAwards([{...sums[0], gap: 0.04}, sums[1]]).find(a => a.id === 'boldest')).toMatchObject({winners: [0], value: 0.04})
    expect(buildAwards([summarize([]), summarize([])])).toEqual([])
    expect(buildAwards([])).toEqual([])
})

test('two players and a single round', () => {
    const one = [1, 2].map(n => buildRounds(`player${n}`, calls2.slice(0, 1), tricks2.slice(0, 1)))
    const race = buildRace(one)
    expect(race.totals).toEqual([[0, 0], [12, 10]])
    expect(summarize(one[0])).toMatchObject({played: 1, hits: 1, accuracy: 1, best: [one[0][0]], worst: null})
    expect(rankPlayers(race.totals[1])).toEqual({order: [0, 1], ranks: [1, 2]})
})

test('ordinals and chunking', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal))
        .toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th'])
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
    expect(chunk([], 13)).toEqual([])
})
