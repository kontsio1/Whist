import {applyPick, Pick, scoreMismatches} from "./optimisticRows";
import {GameDetail, toRows} from "./gamesApi";

// a 3-player game of four rounds with every call and tricks number entered one pick at a time
const CARDS = [1, 2, 3, 2]
const CALLS = [[0, 1, 1], [0, 1, 1], [1, 1, 2], [1, 0, 0]]
const TRICKS = [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]

// the server's rule (server/rules.js entryScore) written out again on its own
const serverScore = (call: number, won: number) => won * 2 + (call === won ? 10 : 0)

const detail = (scored: boolean): GameDetail => ({
    id: 1, status: 'in_progress', startedAt: '', finishedAt: null, playerCount: 3,
    players: [1, 2, 3].map((seat) => ({seat, playerId: seat, name: `P${seat}`, nameInGame: `P${seat}`, totalScore: 0})),
    rounds: CARDS.map((cards, i) => ({
        roundNo: i + 1, cards, dealerSeat: i % 3 + 1,
        entries: [0, 1, 2].map((p) => ({seat: p + 1, calls: CALLS[i][p], tricks: TRICKS[i][p], score: scored ? serverScore(CALLS[i][p], TRICKS[i][p]) : null})),
    })),
})

const empty = () => toRows({
    ...detail(false),
    rounds: detail(false).rounds.map((r) => ({...r, entries: r.entries.map((e) => ({...e, calls: null, tricks: null}))})),
})

test('a whole game replayed pick by pick gives the server\'s points for every round', () => {
    let rows = empty()
    const picks: Pick[] = []
    CARDS.forEach((_, i) => {
        ;[0, 1, 2].forEach((p) => picks.push({kind: 'call', roundNo: i + 1, seat: p + 1, value: CALLS[i][p]}))
        ;[0, 1, 2].forEach((p) => picks.push({kind: 'trick', roundNo: i + 1, seat: p + 1, value: TRICKS[i][p]}))
    })
    picks.forEach((pick) => { rows = applyPick(rows, pick) })
    const server = toRows(detail(true))
    expect(rows.scores).toEqual(server.scores)
    expect(rows.calls).toEqual(server.calls)
    expect(rows.tricks).toEqual(server.tricks)
    expect(scoreMismatches(rows, server)).toEqual([])
})

test('a corrected number re-works the round\'s points, and a missing number leaves them empty', () => {
    let rows = empty()
    ;[0, 1, 2].forEach((p) => { rows = applyPick(rows, {kind: 'call', roundNo: 1, seat: p + 1, value: CALLS[0][p]}) })
    expect(rows.scores).toEqual([])                                   // no tricks yet: no scores row
    rows = applyPick(rows, {kind: 'trick', roundNo: 1, seat: 1, value: 0})
    expect(rows.scores).toEqual([{roundno: 1, player1: 10, player2: null, player3: null}])
    rows = applyPick(rows, {kind: 'trick', roundNo: 1, seat: 1, value: 1})   // corrected: the call of 0 now misses
    expect(rows.scores[0].player1).toBe(2)
    rows = applyPick(rows, {kind: 'call', roundNo: 1, seat: 1, value: 1})    // and the call corrected to match
    expect(rows.scores[0].player1).toBe(12)
})

test('scoreMismatches names the round and seat where the table and the server differ', () => {
    const server = toRows(detail(true))
    const local = {...server, scores: server.scores.map((r) => r.roundno === 2 ? {...r, player2: 99} : r)}
    expect(scoreMismatches(local, server)).toEqual(['round 2 seat 2: table 99, server 12'])
})
