import {ChakraProvider} from "@chakra-ui/react";
import {act, render, screen} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {GameScreen} from "./GameScreen";
import {SHOW_AFTER_MS} from "../Loaders/Loading";
import {LOOP_MS} from "../Loaders/deckFrames";

// the whole-screen load of a game keeps its deck for a full loop (a pick shows none: see GameScreen.optimistic.test.tsx)
const mockHook = {
    playerNames: [{id: 1, username: 'Ann'}, {id: 2, username: 'Ben'}, {id: 3, username: 'Cy'}],
    dealerAndCards: [1, 2, 3, 4].map((roundno) => ({roundno, cards: [1, 2, 3, 2][roundno - 1], dealerplayer: String((roundno - 1) % 3 + 1)})),
    playerCalls: [{roundno: 1, player1: 0, player2: 1, player3: 1}, {roundno: 2, player1: 0, player3: 1}],
    playerTricks: [{roundno: 1, player1: 0, player2: 1, player3: 0}],
    playerScores: [{roundno: 1, player1: 10, player2: 12, player3: 0}],
    loading: false as boolean, problem: null as string | null, reload: jest.fn(),
    addCall: jest.fn(), addTrick: jest.fn(), saveFailed: false, failedPick: null, retry: jest.fn(), flush: jest.fn(), pending: () => false,
}
jest.mock("../../Utils/useGameData", () => ({useGameData: () => mockHook}))

const original = window.matchMedia
const media = (reduced: boolean) => ((query: string) => ({
    matches: reduced && query.includes('reduce'), media: query, onchange: null, addListener: jest.fn(), removeListener: jest.fn(),
    addEventListener: jest.fn(), removeEventListener: jest.fn(), dispatchEvent: jest.fn(),
})) as unknown as typeof window.matchMedia
beforeEach(() => { mockHook.loading = false; jest.useFakeTimers(); window.matchMedia = media(false) })
afterEach(() => { jest.useRealTimers(); window.matchMedia = original })

const tick = (ms: number) => act(async () => { jest.advanceTimersByTime(ms) })
const cards = () => screen.queryAllByTestId('wl-card')
const cell = (name: RegExp) => screen.getByRole('button', {name})

test("the screen's own first load keeps the deck to the end of the loop", async () => {
    const ui = () => <ChakraProvider><MemoryRouter><GameScreen/></MemoryRouter></ChakraProvider>
    mockHook.loading = true
    const {rerender} = render(ui())
    await tick(SHOW_AFTER_MS + 500)
    expect(cards().length).toBeGreaterThan(0)
    mockHook.loading = false
    rerender(ui())
    await tick(SHOW_AFTER_MS + LOOP_MS - 700 - 1)           // 3599 ms after the load began
    expect(cards().length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', {name: /^Ann, round 2,/})).toBeNull()
    await tick(1)
    expect(cards()).toHaveLength(0)
    expect(cell(/^Ann, round 2,/)).toBeTruthy()
})
