import {aceFor, inProgress, startRematch, statusText} from "./menu";
import {createGame, getGame} from "./gamesApi";
import {SavedGame} from "./savedGame";

jest.mock("./gamesApi", () => ({createGame: jest.fn(), getGame: jest.fn()}))

const game: SavedGame = {
    id: 12, names: ['Ann', 'Ben', 'Cat', 'Dan'], totals: [20, 52, 40, 50], order: [1, 3, 2, 0], ranks: [4, 1, 3, 2],
    round: 7, totalRounds: 25, cards: 7, finished: false, leaders: ['Ben'], topTotal: 52,
}

describe('the Ace', () => {
    test('is Resume while a game is in progress', () => {
        expect(inProgress(game)).toBe(true)
        expect(aceFor(game)).toBe('resume')
    })
    test('is Rematch when the newest game is finished or abandoned', () => {
        expect(aceFor({...game, finished: true})).toBe('rematch')
        expect(aceFor({...game, abandoned: true})).toBe('rematch')
        expect(inProgress({...game, abandoned: true})).toBe(false)
    })
    test('has nothing to deal when the server holds no game', () => {
        expect(inProgress(null)).toBe(false)
        expect(aceFor(null)).toBe('none')
    })
})

describe('the status line', () => {
    test('gives the round and who leads', () => expect(statusText(game)).toBe('Round 7 of 25 · Ben leads with 52'))
    test('gives only the round before anyone has scored', () => expect(statusText({...game, totals: [0, 0, 0, 0], topTotal: 0, leaders: []})).toBe('Round 7 of 25'))
    test('says no game is in progress after a finished or abandoned one', () => {
        expect(statusText({...game, finished: true})).toBe('No game in progress')
        expect(statusText({...game, abandoned: true})).toBe('No game in progress')
    })
    test('says there is no game yet on a fresh server', () => expect(statusText(null)).toBe('No game yet'))
})

test('a rematch makes a game with the same players in seat order and the first deal one seat on', async () => {
    ;(getGame as jest.Mock).mockResolvedValue({
        id: 12, playerCount: 3, rounds: [{dealerSeat: 3}],
        players: [{seat: 1, playerId: 5}, {seat: 2, playerId: 9}, {seat: 3, playerId: 2}],
    })
    ;(createGame as jest.Mock).mockResolvedValue({id: 40})
    expect(await startRematch(12)).toBe(40)
    expect(createGame).toHaveBeenCalledWith([5, 9, 2], 1)
})
