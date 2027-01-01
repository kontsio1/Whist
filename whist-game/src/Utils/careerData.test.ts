import {loadCareerGames} from "./careerData";

const entry = (seat: number, calls: number | null, tricks: number | null, score: number | null) => ({seat, calls, tricks, score})

test('loadCareerGames reads /career-games once and gives one GameRows per game, in the order the server sent', async () => {
    const api = require('../api').default
    api.get = jest.fn().mockResolvedValue({data: [
        {id: 3, status: 'finished', startedAt: '', finishedAt: '', playerCount: 2,
            players: [{seat: 1, playerId: 1, name: 'Ann', nameInGame: 'Ann', totalScore: 12}, {seat: 2, playerId: 2, name: 'Ben', nameInGame: 'Ben', totalScore: 0}],
            rounds: [{roundNo: 1, cards: 1, dealerSeat: 1, entries: [entry(1, 1, 1, 12), entry(2, 0, 0, 10)]}]},
        {id: 5, status: 'abandoned', startedAt: '', finishedAt: null, playerCount: 2,
            players: [{seat: 1, playerId: 2, name: 'Ben', nameInGame: 'Ben', totalScore: 0}, {seat: 2, playerId: 1, name: 'Ann', nameInGame: 'Ann', totalScore: 0}],
            rounds: [{roundNo: 1, cards: 1, dealerSeat: 1, entries: [entry(1, null, null, null), entry(2, null, null, null)]}]},
    ]})
    const games = await loadCareerGames()
    expect(api.get).toHaveBeenCalledTimes(1)
    expect(api.get.mock.calls[0][0]).toBe('/career-games')
    expect(games.map(g => [g.gameId, g.status])).toEqual([[3, 'finished'], [5, 'abandoned']])
    expect(games[0].playerIds).toEqual([1, 2])
    expect(games[0].scores).toEqual([{roundno: 1, player1: 12, player2: 10}])
    expect(games[1].playerIds).toEqual([2, 1])
    expect(games[1].calls).toEqual([])
})
