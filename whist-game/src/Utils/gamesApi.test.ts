import {GameDetail, toRows} from "./gamesApi";

const entry = (seat: number, calls: number | null, tricks: number | null, score: number | null) => ({seat, calls, tricks, score})

const game: GameDetail = {
    id: 7, status: 'in_progress', startedAt: '', finishedAt: null, playerCount: 2,
    players: [
        {seat: 1, playerId: 11, name: 'Ann', nameInGame: 'Ann', totalScore: 12},
        {seat: 2, playerId: 12, name: 'Ben', nameInGame: 'ben ', totalScore: 0},
    ],
    rounds: [
        {roundNo: 1, cards: 1, dealerSeat: 2, entries: [entry(1, 1, 1, 12), entry(2, 0, 0, 10)]},
        {roundNo: 2, cards: 2, dealerSeat: 1, entries: [entry(1, 1, null, null), entry(2, null, null, null)]},
        {roundNo: 3, cards: 3, dealerSeat: 2, entries: [entry(1, null, null, null), entry(2, null, null, null)]},
    ],
}

test('a game becomes the wide rows the screens read: one row per round with a value, a column per seat', () => {
    const rows = toRows(game)
    expect(rows.gameId).toBe(7)
    expect(rows.playerIds).toEqual([11, 12])
    expect(rows.names).toEqual(['Ann', 'ben '])
    expect(rows.dealers).toEqual([
        {roundno: 1, cards: 1, dealerplayer: '2'}, {roundno: 2, cards: 2, dealerplayer: '1'}, {roundno: 3, cards: 3, dealerplayer: '2'},
    ])
    expect(rows.calls).toEqual([{roundno: 1, player1: 1, player2: 0}, {roundno: 2, player1: 1, player2: null}])
    expect(rows.tricks).toEqual([{roundno: 1, player1: 1, player2: 0}])
    expect(rows.scores).toEqual([{roundno: 1, player1: 12, player2: 10}])
})

test('a game with nothing entered has no rows but still has its dealer table', () => {
    const rows = toRows({...game, rounds: game.rounds.map(r => ({...r, entries: r.entries.map(e => entry(e.seat, null, null, null))}))})
    expect([rows.calls, rows.tricks, rows.scores]).toEqual([[], [], []])
    expect(rows.dealers).toHaveLength(3)
})

test('resumeGame posts to the resume endpoint of that game and answers with the game', async () => {
    const api = require('../api').default
    api.post = jest.fn().mockResolvedValue({data: {id: 5, status: 'in_progress'}})
    const {resumeGame} = require('./gamesApi')
    expect(await resumeGame(5)).toEqual({id: 5, status: 'in_progress'})
    expect(api.post.mock.calls[0][0]).toBe('/games/5/resume')
})

test('the latest game is the one in progress even when it is an older one, else the newest game', async () => {
    const api = require('../api').default
    const {getLatestGame} = require('./gamesApi')
    api.get = jest.fn()
        .mockResolvedValueOnce({data: {total: 1, games: [{id: 2, status: 'in_progress'}]}})
    expect((await getLatestGame()).id).toBe(2)
    expect(api.get.mock.calls[0][1].params).toEqual({limit: 1, offset: 0, status: 'in_progress'})
    api.get = jest.fn()
        .mockResolvedValueOnce({data: {total: 0, games: []}})
        .mockResolvedValueOnce({data: {total: 3, games: [{id: 9, status: 'abandoned'}]}})
    expect((await getLatestGame()).id).toBe(9)
    api.get = jest.fn().mockResolvedValue({data: {total: 0, games: []}})
    expect(await getLatestGame()).toBeNull()
})
