import {medalPoints, medalProgress} from "./medals";
import {allTime, careerOf, finishedGames, knownPlayers, percent, playedGames, rate, seatTotals} from "./career";
import {ALL, G1, G2, G3, G4, G5, makeGame} from "./careerFixture";
import {playingStyle} from "./playingStyle";
import {seatRounds} from "./career";

const ANN = 1, BEN = 2, CAT = 3

test('only finished games count: an abandoned and an in-progress game are left out of everything', () => {
    expect(finishedGames(ALL).map(g => g.gameId)).toEqual([1, 2, 3])
    expect(playedGames(ANN, ALL).map(g => g.gameId)).toEqual([1, 2, 3]) // not game 4, though Ann sat in it
    expect(playedGames(BEN, ALL).map(g => g.gameId)).toEqual([1, 2])    // not 4 or 5
    expect(careerOf(ANN, [G4, G5]).totals).toEqual({games: 0, wins: 0, winRate: null, average: null, exact: null, best: null})
})

test('a game total is the sum of the score rows, each place counts the players ahead, a tie for first is a win for each', () => {
    expect(seatTotals(G1)).toEqual([18, 24])
    expect(seatTotals(G2)).toEqual([34, 34, 14])
    expect(seatTotals(G3)).toEqual([16, 10])
    const ann = playedGames(ANN, ALL), ben = playedGames(BEN, ALL), cat = playedGames(CAT, ALL)
    expect(ann.map(g => [g.score, g.place, g.won, g.players])).toEqual([[18, 2, false, 2], [34, 1, true, 3], [16, 1, true, 2]])
    expect(ben.map(g => [g.score, g.place, g.won])).toEqual([[24, 1, true], [34, 1, true]])
    expect(cat.map(g => [g.score, g.place, g.won])).toEqual([[14, 3, false], [10, 2, false]])
})

test('Ann: the six totals', () => {
    const {totals} = careerOf(ANN, ALL)
    expect(totals.games).toBe(3)
    expect(totals.wins).toBe(2)
    expect(totals.winRate).toBeCloseTo(66.667, 2)
    expect(percent(totals.winRate)).toBe(67)
    expect(totals.average).toBe(22.7)           // (18 + 34 + 16) / 3, one decimal
    expect(totals.exact).toBeCloseTo(62.5, 5)   // 5 exact calls in 8 rounds
    expect(totals.best).toBe(34)
})

test('Ben and Cat: totals from their own finished games only', () => {
    expect(careerOf(BEN, ALL).totals).toMatchObject({games: 2, wins: 2, winRate: 100, average: 29, best: 34})
    expect(careerOf(BEN, ALL).totals.exact).toBeCloseTo(83.333, 2)
    expect(careerOf(CAT, ALL).totals).toEqual({games: 2, wins: 0, winRate: 0, average: 12, exact: 40, best: 14})
})

test('Form: places, and the last games newest first', () => {
    const {form} = careerOf(ANN, ALL)
    expect(form.places).toEqual([2, 1, 0, 0])
    expect(form.last.map(g => g.gameId)).toEqual([3, 2, 1])
    expect(careerOf(CAT, ALL).form.places).toEqual([0, 1, 1, 0])
    const many = Array.from({length: 7}, (_, i) => makeGame(10 + i, 'finished', [1, 2], [[1, 1, [1, 0], [1, 0]]]))
    expect(careerOf(ANN, many).form.last.map(g => g.gameId)).toEqual([16, 15, 14, 13, 12])
})

test('Calls: by number called, by round size, dealing or not, how the misses split', () => {
    const {calls} = careerOf(ANN, ALL)
    expect(calls.byCall).toEqual([
        {call: 0, plus: false, count: 2, hits: 1}, {call: 1, plus: false, count: 4, hits: 3}, {call: 2, plus: false, count: 2, hits: 1},
    ])
    expect(calls.bySize).toEqual([{from: 1, to: 3, count: 8, hits: 5}])
    expect(calls.dealing).toEqual({count: 4, hits: 3})
    expect(calls.notDealing).toEqual({count: 4, hits: 2})
    expect(rate(calls.dealing)).toBe(75)
    expect(calls.misses).toEqual({fewer: 1, exact: 5, more: 2}) // won 1 fewer than called once, more than called twice
})

test('calls of four or more share one row, and round sizes fall into their bands', () => {
    const big = makeGame(20, 'finished', [1, 2], [
        [5, 1, [4, 1], [4, 1]], [6, 2, [5, 1], [0, 6]], [12, 1, [1, 5], [1, 5]], [9, 2, [3, 5], [4, 5]],
    ])
    const {calls} = careerOf(ANN, [big])
    expect(calls.byCall).toEqual([{call: 1, plus: false, count: 1, hits: 1}, {call: 3, plus: false, count: 1, hits: 0}, {call: 4, plus: true, count: 2, hits: 1}])
    expect(calls.bySize).toEqual([{from: 4, to: 7, count: 2, hits: 1}, {from: 8, to: 10, count: 1, hits: 0}, {from: 11, to: null, count: 1, hits: 1}])
})

test('Rivals: games finished ahead, a tie is neither, nemesis and easiest rival', () => {
    const {rivals} = careerOf(ANN, ALL)
    expect(rivals.list.map(r => [r.playerId, r.games, r.ahead, r.behind, r.tied])).toEqual([[BEN, 2, 0, 1, 1], [CAT, 2, 2, 0, 0]])
    expect(rivals.nemesis?.playerId).toBe(BEN)
    expect(rivals.easiest?.playerId).toBe(CAT)
    expect(rivals.nemesis?.name).toBe('Ben')
    const cat = careerOf(CAT, ALL).rivals // Cat lost to everybody
    expect(cat.nemesis?.playerId).toBeDefined()
    expect(cat.list.every(r => r.ahead === 0)).toBe(true)
})

test('no nemesis for a player who beats every rival, no easiest rival for one who loses to every rival', () => {
    const win = makeGame(70, 'finished', [1, 2, 3], [[2, 1, [2, 0, 0], [2, 0, 0]]]) // Ann 14, Ben 10, Cat 10
    const a = careerOf(ANN, [win]).rivals
    expect(a.nemesis).toBeNull()
    expect(a.easiest).not.toBeNull()
    const b = careerOf(BEN, [win]).rivals // Ben lost to Ann, tied Cat
    expect(b.easiest).toBeNull()
    expect(b.nemesis?.playerId).toBe(ANN)
    const lose = makeGame(71, 'finished', [1, 2, 3], [[2, 1, [1, 0, 0], [0, 1, 1]]]) // Ann 0, Ben 2, Cat 2
    const c = careerOf(ANN, [lose]).rivals
    expect(c.easiest).toBeNull()
    expect(c.nemesis).not.toBeNull()
})

test('a single rival is the nemesis when they lead, the easiest rival otherwise; nobody shared, nobody', () => {
    expect(careerOf(BEN, [G1]).rivals).toMatchObject({nemesis: null, easiest: {playerId: ANN}}) // Ben beat Ann
    expect(careerOf(ANN, [G1]).rivals).toMatchObject({nemesis: {playerId: BEN}, easiest: null})
    const solo = makeGame(30, 'finished', [1], [[1, 1, [1], [1]]])
    expect(careerOf(ANN, [solo]).rivals).toEqual({list: [], nemesis: null, easiest: null})
})

test('Records: best and worst game, longest win streak, longest exact run, playing style over all games', () => {
    const {records} = careerOf(ANN, ALL)
    expect(records.best).toEqual({gameId: 2, score: 34})
    expect(records.worst).toEqual({gameId: 3, score: 16})
    expect(records.winStreak).toBe(2) // lost game 1, won 2 and 3
    expect(records.exactRun).toBe(3)  // all three rounds of game 2; a run ends with its game
    expect(records.style.onTarget).toBeCloseTo(62.5, 5)
    expect(records.style.bigCalls).toBeCloseTo(50, 5)      // two calls of 2 or more, one made
    expect(records.style.bounceBack).toBeCloseTo(50, 5)    // two rounds after a miss in the same game, one made
    expect(records.style.closeness).toBeCloseTo(62.5, 5)   // 3 tricks off in 8 rounds
    expect(records.style.boldness).toBeCloseTo(60, 5)      // 18 called x players against 2 x 15 cards
})

test('playing style over one game is the game measures, and a game never continues into the next', () => {
    const only = careerOf(ANN, [G1]).records.style
    expect(only).toEqual(playingStyle(seatRounds(G1)[0], 2))
    // the last round of one game is a miss and the first of the next a hit: that is no bounce back
    const miss = makeGame(40, 'finished', [1, 2], [[1, 1, [1, 0], [0, 1]]])
    const hit = makeGame(41, 'finished', [1, 2], [[1, 1, [1, 0], [1, 0]]])
    expect(careerOf(ANN, [miss, hit]).records.style.bounceBack).toBeNull()
})

test('a best game tied on score is the newest one, like the server', () => {
    const a = makeGame(50, 'finished', [1, 2], [[1, 1, [1, 0], [1, 0]]]), b = makeGame(51, 'finished', [1, 2], [[1, 1, [1, 0], [1, 0]]])
    const {records} = careerOf(ANN, [a, b])
    expect(records.best?.gameId).toBe(51)
    expect(records.worst?.gameId).toBe(50)
})

test('an empty player has empty figures, not zeros that look like results', () => {
    const c = careerOf(99, ALL)
    expect(c.totals).toEqual({games: 0, wins: 0, winRate: null, average: null, exact: null, best: null})
    expect(c.records.best).toBeNull()
    expect(c.records.style.onTarget).toBeNull()
    expect(c.form.last).toEqual([])
})

test('known players: the name of the latest game, most finished games first', () => {
    const renamed = makeGame(6, 'in_progress', [3, 1], [])
    renamed.names = ['Catherine', 'Ann']
    expect(knownPlayers([...ALL, renamed]).map(p => [p.id, p.name, p.finished])).toEqual([[1, 'Ann', 3], [2, 'Ben', 2], [3, 'Catherine', 2]])
})

test('All time by wins: a tie for first is a win for each, ties share the rank and fall back to the average', () => {
    const rows = allTime(ALL)
    expect(rows.map(r => [r.name, r.wins, r.rank])).toEqual([['Ben', 2, 1], ['Ann', 2, 1], ['Cat', 0, 3]])
    expect(rows.map(r => [r.games, r.average, r.best])).toEqual([[2, 29, 34], [3, 22.7, 34], [2, 12, 14]])
})

test('All time by medals: the points are bronze 1, silver 2, gold 3 over the medals of each player, and ties share the rank', () => {
    const rows = allTime(ALL, 'medals')
    expect(rows.map(r => r.medals)).toEqual(rows.map(r => medalPoints(medalProgress(r.id, ALL))))
    expect(rows.map(r => r.medals)).toEqual([...rows.map(r => r.medals)].sort((a, b) => b - a))
    rows.forEach((r, i) => expect(r.rank).toBe(i > 0 && rows[i - 1].medals === r.medals ? rows[i - 1].rank : i + 1))
    expect(rows.some(r => r.medals > 0)).toBe(true)
})

test('All time by average score and by exact %', () => {
    expect(allTime(ALL, 'average').map(r => [r.name, r.rank])).toEqual([['Ben', 1], ['Ann', 2], ['Cat', 3]])
    expect(allTime(ALL, 'exact').map(r => [r.name, r.exact === null ? null : Math.round(r.exact)])).toEqual([['Ben', 83], ['Ann', 63], ['Cat', 40]])
    const flipped = allTime([makeGame(60, 'finished', [1, 2], [[2, 1, [1, 1], [1, 1]]])], 'average') // 12 each: a tie
    expect(flipped.map(r => r.rank)).toEqual([1, 1])
})

test('All time leaves out players with no finished game, and is empty without games', () => {
    expect(allTime([G4, G5])).toEqual([])
    expect(allTime([])).toEqual([])
})
