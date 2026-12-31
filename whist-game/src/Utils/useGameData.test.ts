import {act, renderHook, waitFor} from "@testing-library/react";
import api from "../api";
import {useGameData} from "./useGameData";

// the real api module pulls in axios (ESM), which Jest here cannot load: stand it in
jest.mock("../api", () => ({__esModule: true, default: {get: jest.fn(), post: jest.fn()}}))
const mockApi = api as unknown as {get: jest.Mock, post: jest.Mock}

// 3 players and one round of 5 cards; each test says which calls and tricks are already in
const entries = (calls: Record<string, number>, tricks: Record<string, number>) => [1, 2, 3].map(seat => ({
    seat, calls: calls[`player${seat}`] ?? null, tricks: tricks[`player${seat}`] ?? null, score: null,
}))
const serve = (calls: Record<string, number>, tricks: Record<string, number>) => mockApi.get.mockImplementation(async (url: string) => ({
    data: url === '/games/7' ? {
        id: 7, status: 'in_progress', startedAt: '', finishedAt: null, playerCount: 3,
        players: ['Ann', 'Bo', 'Cy'].map((name, i) => ({seat: i + 1, playerId: i + 10, name, nameInGame: name, totalScore: 0})),
        rounds: [{roundNo: 1, cards: 5, dealerSeat: 1, entries: entries(calls, tricks)}],
    } : undefined
}))

const load = async () => {
    const view = renderHook(() => useGameData(7))
    await waitFor(() => expect(view.result.current.loading).toBe(false))
    return view
}

beforeEach(() => {
    mockApi.get.mockReset()
    mockApi.post.mockReset()
    mockApi.post.mockResolvedValue({})
})

test('a call that breaks the rule is refused and never posted', async () => {
    serve({player1: 2, player2: 2}, {})
    const {result} = await load()
    let verdict: any
    await act(async () => { verdict = await result.current.addCall(1, 'player3', 1) })
    expect(verdict.ok).toBe(false)
    expect(mockApi.post).not.toHaveBeenCalled()
})

test('a call that follows the rule is saved on the address of its game', async () => {
    serve({player1: 2, player2: 2}, {})
    const {result} = await load()
    await act(async () => { await result.current.addCall(1, 'player3', 0) })
    expect(mockApi.post).toHaveBeenCalledWith('/games/7/call', {roundNo: 1, player3: 0}, expect.anything())
})

test('tricks that overshoot the cards are refused', async () => {
    serve({}, {player1: 3, player2: 1})
    const {result} = await load()
    let verdict: any
    await act(async () => { verdict = await result.current.addTrick(1, 'player3', 2) })
    expect(verdict.ok).toBe(false)
    expect(mockApi.post).not.toHaveBeenCalled()
})

test('the last empty trick cell is forced, but a filled one can be corrected', async () => {
    serve({}, {player1: 2, player2: 1, player3: 2})
    const {result} = await load()
    let swap: any
    // player 3 already holds 2, the others make 3: changing to 1 would break the sum but must be allowed
    await act(async () => { swap = await result.current.addTrick(1, 'player3', 1) })
    expect(swap.ok).toBe(true)
    expect(mockApi.post).toHaveBeenCalledWith('/games/7/trick', {roundNo: 1, player3: 1}, expect.anything())

    mockApi.post.mockClear()
    serve({}, {player1: 2, player2: 1})
    const second = await load()
    let wrong: any
    await act(async () => { wrong = await second.result.current.addTrick(1, 'player3', 1) })
    expect(wrong.ok).toBe(false)
    expect(mockApi.post).not.toHaveBeenCalled()
})

test('a game that does not exist is reported, not left loading', async () => {
    mockApi.get.mockRejectedValue({response: {status: 404}})
    const view = renderHook(() => useGameData(7))
    await waitFor(() => expect(view.result.current.loading).toBe(false))
    expect(view.result.current.problem).toBe('missing')
})

test('a server that cannot be reached is reported as such', async () => {
    mockApi.get.mockRejectedValue(new Error('Network Error'))
    const view = renderHook(() => useGameData(7))
    await waitFor(() => expect(view.result.current.loading).toBe(false))
    expect(view.result.current.problem).toBe('unreachable')
})
