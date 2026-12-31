import {GameData} from "../Autoplay/autoplayFlow";
import {joinNames, ordinal, rematchDealer, winnerResult} from "./winnerResult";

// rows as the server sends them: round numbers under `roundno`, one column per player
const game = (names: string[], rounds: number[][], totalRounds = rounds.length, firstDealer = 1): GameData => {
    const row = (roundno: number, values: number[]) =>
        ({roundno, ...Object.fromEntries(values.map((v, i) => [`player${i + 1}`, v]))})
    return {
        gameId: 1, playerIds: names.map((_, i) => i + 1), playerNames: names,
        dealers: Array.from({length: totalRounds}, (_, i) => ({roundno: i + 1, cards: 1, dealerplayer: String(((firstDealer - 1 + i) % names.length) + 1)})),
        calls: [],
        tricks: rounds.map((points, i) => row(i + 1, points.map(() => 1))),
        scores: rounds.map((points, i) => row(i + 1, points))
    } as GameData
}

describe('winnerResult', () => {
    it('ranks four players, with the winner, margin and rounds', () => {
        const r = winnerResult(game(['Ann', 'Ben', 'Cat', 'Dan'], [[2, 12, 4, 10], [2, 12, 4, 10]]))
        expect(r.standings.map((s) => [s.name, s.total, s.place])).toEqual([['Ben', 24, 1], ['Dan', 20, 2], ['Cat', 8, 3], ['Ann', 4, 4]])
        expect(r.winners.map((w) => w.name)).toEqual(['Ben'])
        expect(r.margin).toBe(4)
        expect(r.rounds).toBe(2)
        expect(r.tied).toBe(false)
        expect(r.finished).toBe(true)
    })
    it('shares first place in a tie and has no margin', () => {
        const r = winnerResult(game(['Ann', 'Ben', 'Cat'], [[12, 12, 4]]))
        expect(r.tied).toBe(true)
        expect(r.winners.map((w) => w.name)).toEqual(['Ann', 'Ben'])
        expect(r.margin).toBe(0)
        expect(r.standings.map((s) => s.place)).toEqual([1, 1, 3])
    })
    it('works for two players', () => {
        const r = winnerResult(game(['Ann', 'Ben'], [[4, 12]]))
        expect(r.standings.map((s) => s.name)).toEqual(['Ben', 'Ann'])
        expect(r.margin).toBe(8)
    })
    it('is not finished while rounds are missing, and waits for scores that are not in yet', () => {
        const unfinished = winnerResult(game(['Ann', 'Ben'], [[4, 12]], 3))
        expect(unfinished.finished).toBe(false)
        expect(unfinished.totalRounds).toBe(3)
        const noScores = game(['Ann', 'Ben'], [[4, 12]])
        noScores.scores = []
        expect(winnerResult(noScores).scoresPending).toBe(true)
        expect(winnerResult(noScores).finished).toBe(false)
    })
    it('ignores a round that has no tricks entered yet', () => {
        const g = game(['Ann', 'Ben'], [[4, 12], [2, 2]], 2)
        g.tricks[1] = {roundno: 2, player1: 1} as never
        const r = winnerResult(g)
        expect(r.rounds).toBe(1)
        expect(r.standings[0].total).toBe(12)
    })
})

describe('rematchDealer', () => {
    it('moves the first deal one seat on and wraps round', () => {
        expect(rematchDealer(game(['A', 'B', 'C'], [[1, 1, 1]], 3, 1))).toBe(2)
        expect(rematchDealer(game(['A', 'B', 'C'], [[1, 1, 1]], 3, 3))).toBe(1)
        expect(rematchDealer(game(['A', 'B'], [[1, 1]], 2, 2))).toBe(1)
    })
    it('starts from seat 1 when no dealer was chosen', () => {
        const g = game(['A', 'B', 'C'], [[1, 1, 1]])
        g.dealers = []
        expect(rematchDealer(g)).toBe(2)
    })
})

describe('words', () => {
    it('writes ordinals', () => {
        expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd'])
    })
    it('joins names', () => {
        expect(joinNames(['Ann'])).toBe('Ann')
        expect(joinNames(['Ann', 'Ben'])).toBe('Ann and Ben')
        expect(joinNames(['Ann', 'Ben', 'Cat'])).toBe('Ann, Ben and Cat')
    })
})
