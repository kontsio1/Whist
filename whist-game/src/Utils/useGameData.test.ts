import {act, renderHook, waitFor} from "@testing-library/react";
import api from "../api";
import {useGameData} from "./useGameData";

// the real api module pulls in axios (ESM), which Jest here cannot load: stand it in
jest.mock("../api", () => ({__esModule: true, default: {get: jest.fn(), post: jest.fn()}}))
const mockApi = api as unknown as {get: jest.Mock, post: jest.Mock}

// 3 players and one round of 5 cards; each test says which calls and tricks are already in
const serve = (calls: object, tricks: object) => mockApi.get.mockImplementation(async (url: string) => ({
    data: ({
        '/users': [{username: 'Ann'}, {username: 'Bo'}, {username: 'Cy'}],
        '/dealer': [{roundno: 1, cards: 5, dealerplayer: '1'}],
        '/calls': [calls],
        '/tricks': [tricks],
        '/scores': [],
    } as Record<string, unknown>)[url]
}))

const load = async () => {
    const hook = renderHook(() => useGameData())
    await waitFor(() => expect(hook.result.current.loading).toBe(false))
    return hook
}

beforeEach(() => {
    mockApi.get.mockReset()
    mockApi.post.mockReset()
    mockApi.post.mockResolvedValue({})
})

test('a call that breaks the rule is refused and never posted', async () => {
    serve({roundno: 1, player1: 2, player2: 2}, {roundno: 1})
    const {result} = await load()
    let verdict: any
    await act(async () => { verdict = await result.current.addCall(1, 'player3', 1) })
    expect(verdict.ok).toBe(false)
    expect(mockApi.post).not.toHaveBeenCalled()
})

test('a call that follows the rule is posted as a number', async () => {
    serve({roundno: 1, player1: 2, player2: 2}, {roundno: 1})
    const {result} = await load()
    await act(async () => { await result.current.addCall(1, 'player3', 0) })
    expect(mockApi.post).toHaveBeenCalledWith('/call', {roundNo: 1, player3: 0})
})

test('tricks that overshoot the cards are refused', async () => {
    serve({roundno: 1}, {roundno: 1, player1: 3, player2: 1})
    const {result} = await load()
    let verdict: any
    await act(async () => { verdict = await result.current.addTrick(1, 'player3', 2) })
    expect(verdict.ok).toBe(false)
    expect(mockApi.post).not.toHaveBeenCalled()
})

test('the last empty trick cell is forced, but a filled one can be corrected', async () => {
    serve({roundno: 1}, {roundno: 1, player1: 2, player2: 1, player3: 2})
    const {result} = await load()
    let swap: any
    // player 3 already holds 2, the others make 3: changing to 1 would break the sum but must be allowed
    await act(async () => { swap = await result.current.addTrick(1, 'player3', 1) })
    expect(swap.ok).toBe(true)
    expect(mockApi.post).toHaveBeenCalledWith('/trick', {roundNo: 1, player3: 1})

    mockApi.post.mockClear()
    serve({roundno: 1}, {roundno: 1, player1: 2, player2: 1})
    const second = await load()
    let wrong: any
    await act(async () => { wrong = await second.result.current.addTrick(1, 'player3', 1) })
    expect(wrong.ok).toBe(false)
    expect(mockApi.post).not.toHaveBeenCalled()
})
