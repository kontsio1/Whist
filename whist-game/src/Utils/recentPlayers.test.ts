import api from "../api";
import {getKnownPlayers, moveStoredNames} from "./recentPlayers";

jest.mock("../api", () => ({__esModule: true, default: {get: jest.fn(), post: jest.fn()}}))
const mockGet = api.get as jest.Mock
const mockPost = api.post as jest.Mock

const OLD_KEY = 'whist.recentPlayers'
beforeEach(() => {
    window.localStorage.clear()
    mockGet.mockReset().mockResolvedValue({data: []})
    mockPost.mockReset().mockResolvedValue({data: {}})
})

test('the players come from the server, most games first, then by name', async () => {
    mockGet.mockResolvedValue({data: [
        {id: 1, name: 'Cat', gamesPlayed: 1}, {id: 2, name: 'Ann', gamesPlayed: 3}, {id: 3, name: 'Ben', gamesPlayed: 1},
    ]})
    expect((await getKnownPlayers()).map(p => p.name)).toEqual(['Ann', 'Ben', 'Cat'])
    expect(mockGet).toHaveBeenCalledWith('/players', expect.anything())
})

test('anonymised players ("Former player 17") are not offered as chips', async () => {
    mockGet.mockResolvedValue({data: [
        {id: 1, name: 'Former player 1', gamesPlayed: 9}, {id: 2, name: 'Ann', gamesPlayed: 3}, {id: 3, name: 'former Player 12', gamesPlayed: 5},
        {id: 4, name: 'Former player Bob', gamesPlayed: 1},
    ]})
    expect((await getKnownPlayers()).map(p => p.name)).toEqual(['Ann', 'Former player Bob']) // only the server's own label is hidden
})

test('names an earlier version kept in the browser go to the server once, oldest first, and are then forgotten', async () => {
    window.localStorage.setItem(OLD_KEY, JSON.stringify(['Cat', 'Ben', 'Ann']))
    await getKnownPlayers()
    expect(mockPost.mock.calls.map(c => [c[0], c[1]])).toEqual([
        ['/players', {name: 'Ann'}], ['/players', {name: 'Ben'}], ['/players', {name: 'Cat'}],
    ])
    expect(window.localStorage.getItem(OLD_KEY)).toBeNull()
    await getKnownPlayers()
    expect(mockPost).toHaveBeenCalledTimes(3) // nothing left to send
})

test('when the server cannot be reached the old names stay for the next visit; a refused name is dropped', async () => {
    window.localStorage.setItem(OLD_KEY, JSON.stringify(['Ann', 'Ben']))
    mockPost.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue({data: {}})
    await moveStoredNames()
    expect(window.localStorage.getItem(OLD_KEY)).not.toBeNull()
    mockPost.mockReset().mockRejectedValueOnce({response: {status: 400}}).mockResolvedValue({data: {}})
    await moveStoredNames()
    expect(window.localStorage.getItem(OLD_KEY)).toBeNull()
})

test('damaged storage is not an error and is cleared', async () => {
    window.localStorage.setItem(OLD_KEY, '{oops')
    await expect(moveStoredNames()).resolves.toBeUndefined()
    expect(mockPost).not.toHaveBeenCalled()
    expect(window.localStorage.getItem(OLD_KEY)).toBeNull()
})
