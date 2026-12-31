import {buildRounds, RoundResult} from "./gameStats";
import api from "../api";
import {describeGame, eraseWarning, leadText, loadSavedGame, roundsInGame, winnerText} from "./savedGame";

jest.mock("../api", () => ({__esModule: true, default: {get: jest.fn(), post: jest.fn()}})) // axios is ESM-only under Jest

// two players: Ann called 1 and won 1 (12 points) in round 1 and called 0 / won 1 (2) in round 2; Ben the other way
const rounds = (calls: number[][], tricks: number[][]) => [0, 1].map(p => buildRounds(`player${p + 1}`,
    calls.map((r, i) => ({roundno: i + 1, player1: r[0], player2: r[1]})),
    tricks.map((r, i) => ({roundno: i + 1, player1: r[0], player2: r[1]}))))

test('the number of rounds follows the players', () => {
    expect([2, 3, 4, 5, 6].map(roundsInGame)).toEqual([51, 33, 25, 19, 16])
})

test('a game in progress: the round after the last finished one, its cards, the standings', () => {
    const game = describeGame(['Ann', 'Ben'], rounds([[1, 0], [0, 1]], [[1, 0], [1, 0]]))
    expect(game).toMatchObject({round: 3, cards: 3, totalRounds: 51, finished: false, totals: [14, 10], order: [0, 1], ranks: [1, 2], leaders: ['Ann'], topTotal: 14})
    expect(leadText(game)).toBe('Ann leads with 14')
    expect(eraseWarning(game)).toBe("The game at round 3 (Ann leads with 14) will be erased. This can't be undone.")
})

const detail = {
    id: 5, status: 'in_progress', startedAt: '', finishedAt: null, playerCount: 2,
    players: [{seat: 1, playerId: 1, name: 'Ann', nameInGame: 'Ann', totalScore: 12}, {seat: 2, playerId: 2, name: 'Ben', nameInGame: 'Ben', totalScore: 10}],
    rounds: [{roundNo: 1, cards: 1, dealerSeat: 1, entries: [{seat: 1, calls: 1, tricks: 1, score: 12}, {seat: 2, calls: 0, tricks: 0, score: 10}]},
             {roundNo: 2, cards: 2, dealerSeat: 2, entries: [{seat: 1, calls: null, tricks: null, score: null}, {seat: 2, calls: null, tricks: null, score: null}]}],
}
const serve = (games: object[]) => (api.get as jest.Mock).mockImplementation((url: string) =>
    Promise.resolve({data: url === '/games' ? {total: games.length, games} : detail}))

test('the newest game on the server is the saved game', async () => {
    serve([{id: 5}])
    expect(await loadSavedGame()).toMatchObject({names: ['Ann', 'Ben'], totals: [12, 10], round: 2, cards: 2, finished: false, incomplete: false})
    expect(api.get).toHaveBeenCalledWith('/games', expect.objectContaining({params: {limit: 1, offset: 0}}))
})

test('a server with no game has no saved game', async () => {
    serve([])
    expect(await loadSavedGame()).toBeNull()
})

test('the hand size comes from the dealer table, which counts back down after the middle of the game', () => {
    const none: never[] = []
    const rows = (n: number) => Array.from({length: n}, (_, i) => ({roundno: i + 1, cards: i + 1 <= 12 ? i + 1 : 25 - (i + 1)}))
    const at = (done: number) => describeGame(['A', 'B', 'C', 'D'], [0, 1, 2, 3].map(() => Array.from({length: done}, (_, i) =>
        ({round: i + 1, call: 0, tricks: 0, hit: true, score: 10} as RoundResult))), true, rows(24))
    expect(at(3).cards).toBe(4)   // round 4: before the peak
    expect(at(13).cards).toBe(11) // round 14 of 25: 25 - 14
    expect(describeGame(['A', 'B'], [none, none]).cards).toBe(1) // no table: the round number
})

test('a game whose dealer table is missing is marked incomplete', () => {
    const r = rounds([[1, 0]], [[1, 0]])
    expect(describeGame(['Ann', 'Ben'], r).incomplete).toBe(false)
    const game = describeGame(['Ann', 'Ben'], r, false)
    expect(game.incomplete).toBe(true)
    expect(eraseWarning(game)).toBe("The game that was not set up completely (2 players) will be erased. This can't be undone.")
})

test('a round only counts once every player has a call and a trick', () => {
    const calls = [[1, 0], [0, 1]].map((r, i) => ({roundno: i + 1, player1: r[0], player2: r[1]}))
    const tricks = [{roundno: 1, player1: 1, player2: 0}, {roundno: 2, player1: 1, player2: null}]
    const game = describeGame(['Ann', 'Ben'], [0, 1].map(p => buildRounds(`player${p + 1}`, calls, tricks)))
    expect(game.round).toBe(2) // round 2 is still being played
})

test('before anyone scored there is no leader to name; ties name everybody', () => {
    const fresh = describeGame(['Ann', 'Ben'], [[], []])
    expect(fresh).toMatchObject({round: 1, cards: 1, topTotal: 0})
    expect(leadText(fresh)).toBe('')
    expect(eraseWarning(fresh)).toBe("The game at round 1 will be erased. This can't be undone.")
    const tied = describeGame(['Ann', 'Ben'], rounds([[1, 1]], [[1, 1]]))
    expect(leadText(tied)).toBe('Ann and Ben lead with 12')
    const three = describeGame(['A', 'B', 'C'], [0, 1, 2].map(p => buildRounds(`player${p + 1}`, [{roundno: 1, player1: 1, player2: 1, player3: 1}], [{roundno: 1, player1: 1, player2: 1, player3: 1}])))
    expect(leadText(three)).toBe('3 players lead with 12')
})

test('a finished game says who won and is described as finished', () => {
    const n = roundsInGame(2)
    const calls = Array.from({length: n}, (_, i) => ({roundno: i + 1, player1: 1, player2: 0}))
    const tricks = Array.from({length: n}, (_, i) => ({roundno: i + 1, player1: 1, player2: 0}))
    const game = describeGame(['Ann', 'Ben'], [0, 1].map(p => buildRounds(`player${p + 1}`, calls, tricks)))
    expect(game).toMatchObject({finished: true, round: 51, totalRounds: 51})
    expect(winnerText(game)).toBe('Ann won with 612')
    expect(eraseWarning(game)).toContain('The finished game (Ann won with 612)')
})

test('a very long name is cut in the sentence', () => {
    const game = describeGame(['x'.repeat(40), 'Ben'], rounds([[1, 0]], [[1, 0]]))
    expect(leadText(game)).toBe(`${'x'.repeat(23)}… leads with 12`)
})
