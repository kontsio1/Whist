import {ChakraProvider} from "@chakra-ui/react";
import {act, fireEvent, render, screen} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {GameScreen} from "./GameScreen";
import {SHOW_AFTER_MS} from "../Loaders/Loading";
import {LOOP_MS} from "../Loaders/deckFrames";

// the loading overlay on the game screen, with a fake clock: it shows after 200 ms, stays for the whole 3.4 s loop, blocks the screen behind
const mockHook = {
    playerNames: [{id: 1, username: 'Ann'}, {id: 2, username: 'Ben'}, {id: 3, username: 'Cy'}],
    dealerAndCards: [1, 2, 3, 4].map((roundno) => ({roundno, cards: [1, 2, 3, 2][roundno - 1], dealerplayer: String((roundno - 1) % 3 + 1)})),
    playerCalls: [{roundno: 1, player1: 0, player2: 1, player3: 1}, {roundno: 2, player1: 0, player3: 1}],
    playerTricks: [{roundno: 1, player1: 0, player2: 1, player3: 0}],
    playerScores: [{roundno: 1, player1: 10, player2: 12, player3: 0}],
    loading: false as boolean, problem: null as string | null, reload: jest.fn(),
    addCall: jest.fn(), addTrick: jest.fn(),
}
jest.mock("../../Utils/useGameData", () => ({useGameData: () => mockHook}))

const original = window.matchMedia
const media = (reduced: boolean) => ((query: string) => ({
    matches: reduced && query.includes('reduce'), media: query, onchange: null, addListener: jest.fn(), removeListener: jest.fn(),
    addEventListener: jest.fn(), removeEventListener: jest.fn(), dispatchEvent: jest.fn(),
})) as unknown as typeof window.matchMedia
beforeEach(() => { mockHook.loading = false; jest.useFakeTimers(); window.matchMedia = media(false) })
afterEach(() => { jest.useRealTimers(); window.matchMedia = original })

/** a save that finishes when the test says so */
const slowSave = () => {
    let done!: (v: {ok: boolean, message?: string}) => void, fail!: (e: Error) => void
    const promise = new Promise<{ok: boolean, message?: string}>((res, rej) => { done = res; fail = rej })
    return {promise, done, fail}
}
const tick = (ms: number) => act(async () => { jest.advanceTimersByTime(ms) })
const cards = () => screen.queryAllByTestId('wl-card')
const cell = (name: RegExp) => screen.getByRole('button', {name})
const num = (label: string) => screen.getByRole('button', {name: label})
const screenEl = () => document.querySelector('.gsScreen') as HTMLElement
const start = () => {
    render(<ChakraProvider><MemoryRouter><GameScreen/></MemoryRouter></ChakraProvider>)
    fireEvent.click(cell(/^Ben, round 2,/))
    fireEvent.click(num('Call 0'))
}

test('a save under 200 ms shows no overlay at all', async () => {
    const save = slowSave()
    mockHook.addCall.mockReturnValue(save.promise)
    start()
    await tick(SHOW_AFTER_MS - 100)
    save.done({ok: true})
    await tick(0)
    await tick(SHOW_AFTER_MS)
    expect(cards()).toHaveLength(0)
    expect(screenEl()).toHaveAttribute('aria-busy', 'false')
})

test('a slow save covers the screen after 200 ms, keeps it until the loop has ended and ignores taps behind it', async () => {
    const save = slowSave()
    mockHook.addCall.mockReturnValue(save.promise)
    start()
    expect(screenEl()).toHaveAttribute('aria-busy', 'true')
    await tick(SHOW_AFTER_MS - 1)
    expect(cards()).toHaveLength(0)
    fireEvent.click(cell(/^Ann, round 2,/))               // tapped before the deck shows: still ignored
    expect(screen.queryByRole('dialog')).toBeNull()
    await tick(1)
    expect(cards().length).toBeGreaterThan(0)
    expect(document.querySelector('.wlOverlay.wlDim')).not.toBeNull()
    expect(cell(/^Ann, round 2,/)).toBeTruthy()           // the screen stays visible behind
    fireEvent.click(cell(/^Ann, round 2,/))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect((screen.getByRole('button', {name: /undo/i}) as HTMLButtonElement).disabled).toBe(true)

    await tick(300)                                       // the server answers at 500 ms: the loop is not over
    save.done({ok: true})
    await tick(0)
    await tick(SHOW_AFTER_MS + LOOP_MS - 500 - 1)         // 3599 ms after the save started
    expect(cards().length).toBeGreaterThan(0)
    expect(screenEl()).toHaveAttribute('aria-busy', 'true')
    fireEvent.click(cell(/^Ann, round 2,/))
    expect(screen.queryByRole('dialog')).toBeNull()
    await tick(1)                                          // the loop (200 ms delay + 3.4 s) is complete
    expect(cards()).toHaveLength(0)
    expect(screenEl()).toHaveAttribute('aria-busy', 'false')
    fireEvent.click(cell(/^Ann, round 2,/))
    expect(screen.getByRole('dialog')).toBeTruthy()       // usable again
})

test('a slow save that outlasts one loop is held to the end of the loop it is in', async () => {
    const save = slowSave()
    mockHook.addCall.mockReturnValue(save.promise)
    start()
    await tick(SHOW_AFTER_MS + LOOP_MS + 100)             // 100 ms into the second loop
    save.done({ok: true})
    await tick(0)
    await tick(LOOP_MS - 101)
    expect(cards().length).toBeGreaterThan(0)
    await tick(1)
    expect(cards()).toHaveLength(0)
})

test('a failed save: the overlay finishes its loop, then the warning and Retry appear and the value is kept', async () => {
    const save = slowSave()
    mockHook.addCall.mockReturnValueOnce(save.promise)
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    start()
    await tick(SHOW_AFTER_MS + 300)
    save.fail(new Error('down'))
    await tick(0)
    expect(cards().length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', {name: 'Retry'})).toBeNull()
    await tick(SHOW_AFTER_MS + LOOP_MS - 500 - 1)
    expect(cards().length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', {name: 'Retry'})).toBeNull()
    await tick(1)
    expect(cards()).toHaveLength(0)
    expect(screen.getByText(/Could not save/i)).toBeTruthy()
    mockHook.addCall.mockResolvedValue({ok: true})
    fireEvent.click(screen.getByRole('button', {name: 'Retry'}))
    await tick(0)
    expect(mockHook.addCall).toHaveBeenCalledTimes(2)
    expect(mockHook.addCall).toHaveBeenLastCalledWith(2, 'player2', 0)
})

test("the server's refusal of a call is shown after the overlay has gone", async () => {
    const save = slowSave()
    mockHook.addCall.mockReturnValue(save.promise)
    start()
    await tick(SHOW_AFTER_MS + 100)
    save.done({ok: false, message: 'Not that one.'})
    await tick(0)
    expect(screen.queryByText('Not that one.')).toBeNull()
    await tick(SHOW_AFTER_MS + LOOP_MS - 300 - 1)
    expect(screen.queryByText('Not that one.')).toBeNull()
    await tick(1)
    expect(await screen.findByText('Not that one.')).toBeTruthy()
    expect(cards()).toHaveLength(0)
})

test('undo is covered by the overlay in the same way', async () => {
    mockHook.addCall.mockResolvedValue({ok: true})
    render(<ChakraProvider><MemoryRouter><GameScreen/></MemoryRouter></ChakraProvider>)
    fireEvent.click(cell(/^Ann, round 1,/))               // a correction (0 -> 1) makes undo possible
    fireEvent.click(num('Call 1'))
    await tick(0)
    const undo = screen.getByRole('button', {name: /undo/i}) as HTMLButtonElement
    expect(undo.disabled).toBe(false)
    const save = slowSave()
    mockHook.addCall.mockReturnValue(save.promise)
    fireEvent.click(undo)
    await tick(SHOW_AFTER_MS)
    expect(cards().length).toBeGreaterThan(0)
    save.done({ok: true})
    await tick(0)
    expect(cards().length).toBeGreaterThan(0)
    await tick(LOOP_MS - 1)                                // 3599 ms after the undo was tapped
    expect(cards().length).toBeGreaterThan(0)
    await tick(1)
    expect(cards()).toHaveLength(0)
})

test('with reduced motion the still deck is held for the same time', async () => {
    window.matchMedia = media(true)
    const save = slowSave()
    mockHook.addCall.mockReturnValue(save.promise)
    start()
    await tick(SHOW_AFTER_MS + 100)
    expect(cards().length).toBeGreaterThan(0)
    expect((cards()[0] as HTMLElement).style.transform).toContain('translate(0px,0px) rotate(0deg)') // still and squared
    save.done({ok: true})
    await tick(0)
    await tick(SHOW_AFTER_MS + LOOP_MS - 300 - 1)
    expect(cards().length).toBeGreaterThan(0)
    await tick(1)
    expect(cards()).toHaveLength(0)
})

test('focus goes back to the edited cell once the overlay has gone', async () => {
    const save = slowSave()
    mockHook.addCall.mockReturnValue(save.promise)
    start()
    await tick(SHOW_AFTER_MS)
    save.done({ok: true})
    await tick(0)
    await tick(LOOP_MS)
    await tick(1)
    expect(document.activeElement).toBe(cell(/^Ben, round 2,/))
})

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
