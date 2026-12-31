import {ChakraProvider} from "@chakra-ui/react";
import {act, fireEvent, render, screen, waitFor} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {GameScreen} from "./GameScreen";

const mockHook = {
    playerNames: [{id: 1, username: 'Ann'}, {id: 2, username: 'Ben'}, {id: 3, username: 'Cy'}],
    dealerAndCards: [1, 2, 3, 4].map((roundno) => ({roundno, cards: [1, 2, 3, 2][roundno - 1], dealerplayer: String((roundno - 1) % 3 + 1)})),
    // round 1 finished; round 2 (2 cards, Ben deals): Cy and Ann have called, Ben (the last) has not
    playerCalls: [{roundno: 1, player1: 0, player2: 1, player3: 1}, {roundno: 2, player1: 0, player3: 1}],
    playerTricks: [{roundno: 1, player1: 0, player2: 1, player3: 0}],
    playerScores: [{roundno: 1, player1: 10, player2: 12, player3: 0}],
    loading: false, problem: null as string | null, reload: jest.fn(),
    addCall: jest.fn(), addTrick: jest.fn(),
}
jest.mock("../../Utils/useGameData", () => ({useGameData: () => mockHook}))

// jsdom has no matchMedia (Chakra needs it) and does not scroll
beforeAll(() => {
    window.matchMedia = window.matchMedia || ((query: string) => ({
        matches: false, media: query, onchange: null, addListener: jest.fn(), removeListener: jest.fn(),
        addEventListener: jest.fn(), removeEventListener: jest.fn(), dispatchEvent: jest.fn(),
    })) as unknown as typeof window.matchMedia
})
beforeEach(() => {
    mockHook.addCall.mockReset().mockResolvedValue({ok: true})
    mockHook.addTrick.mockReset().mockResolvedValue({ok: true})
})

const screenUnderTest = () => render(
    <ChakraProvider><MemoryRouter><GameScreen/></MemoryRouter></ChakraProvider>)
const cell = (name: RegExp) => screen.getByRole('button', {name})
const num = (label: string) => screen.getByRole('button', {name: label}) as HTMLButtonElement

test('a cell without a call opens the Call row; a rule-breaking number is greyed and a pick sends addCall', async () => {
    screenUnderTest()
    fireEvent.click(cell(/^Ben, round 2,/))
    expect(screen.queryByRole('button', {name: /^Won/})).toBeNull()
    expect(num('Call 1').disabled).toBe(true)   // the last caller cannot make the calls add up to the 2 cards
    fireEvent.click(num('Call 0'))
    await waitFor(() => expect(mockHook.addCall).toHaveBeenCalledWith(2, 'player2', 0))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(mockHook.addTrick).not.toHaveBeenCalled()
})

test('a cell with a call shows the Won row and a pick sends addTrick', async () => {
    screenUnderTest()
    fireEvent.click(cell(/^Ann, round 2,/))
    fireEvent.click(num('Won 1'))
    await waitFor(() => expect(mockHook.addTrick).toHaveBeenCalledWith(2, 'player1', 1))
    expect(mockHook.addCall).not.toHaveBeenCalled()
})

test('a refused number shows the rule message and nothing else changes', async () => {
    mockHook.addCall.mockResolvedValue({ok: false, message: 'Not that one.'})
    screenUnderTest()
    fireEvent.click(cell(/^Ben, round 2,/))
    fireEvent.click(num('Call 0'))
    expect(await screen.findByText('Not that one.')).toBeTruthy()
})

test('undo sends the number a corrected cell held before; a first entry cannot be undone', async () => {
    screenUnderTest()
    const undo = screen.getByRole('button', {name: /undo/i}) as HTMLButtonElement
    expect(undo.disabled).toBe(true)
    fireEvent.click(cell(/^Ben, round 2,/))
    fireEvent.click(num('Call 0'))
    await waitFor(() => expect(mockHook.addCall).toHaveBeenCalledTimes(1))
    await act(async () => {})                              // the save has finished
    expect(undo.disabled).toBe(true)                       // a first entry is not undoable
    fireEvent.click(cell(/^Ann, round 1,/))                  // Ann called 0 in round 1: correct it to 1
    fireEvent.click(num('Call 1'))
    await waitFor(() => expect(undo.disabled).toBe(false))
    fireEvent.click(undo)
    await waitFor(() => expect(mockHook.addCall).toHaveBeenLastCalledWith(1, 'player1', 0))
})

test('a round beyond the next uncalled one does not open the picker', () => {
    screenUnderTest()
    fireEvent.click(cell(/^Ann, round 4,/))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(cell(/^Ann, round 3,/))                  // the next round is open
    expect(screen.getByRole('dialog')).toBeTruthy()
})

test('Escape closes the picker and puts the focus back on the cell', () => {
    screenUnderTest()
    const ann = cell(/^Ann, round 3,/)
    ann.focus()
    fireEvent.click(ann)
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Call 0/)
    fireEvent.keyDown(document, {key: 'Escape'})
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(ann)
})

test('a save that fails shows the retry state, and Retry sends the same number again', async () => {
    mockHook.addCall.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue({ok: true})
    jest.spyOn(console, 'error').mockImplementation(() => {})
    screenUnderTest()
    expect(screen.queryByText(/Saving|Saved/)).toBeNull()
    fireEvent.click(cell(/^Ben, round 2,/))
    fireEvent.click(num('Call 0'))
    expect(await screen.findByText(/Could not save that/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', {name: 'Retry'}))
    await waitFor(() => expect(mockHook.addCall).toHaveBeenCalledTimes(2))
    expect(mockHook.addCall).toHaveBeenLastCalledWith(2, 'player2', 0)
    await waitFor(() => expect(screen.queryByText(/Could not save that/)).toBeNull())
    expect(screen.queryByText(/Saving|Saved/)).toBeNull()
})

test('a failed save is not forgotten: no other cell opens until Retry has gone through', async () => {
    mockHook.addCall.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue({ok: true})
    jest.spyOn(console, 'error').mockImplementation(() => {})
    screenUnderTest()
    fireEvent.click(cell(/^Ben, round 2,/))
    fireEvent.click(num('Call 0'))
    expect(await screen.findByText(/Could not save that/)).toBeTruthy()
    fireEvent.click(cell(/^Ann, round 3,/))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText(/Could not save that/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', {name: 'Retry'}))
    await waitFor(() => expect(screen.queryByText(/Could not save that/)).toBeNull())
    // the warning is hidden while the retry is saving (the overlay's moment); the screen is usable once it has gone through
    await waitFor(() => { fireEvent.click(cell(/^Ann, round 3,/)); expect(screen.getByRole('dialog')).toBeTruthy() })
})

test('the title says Game over only when every round is played', () => {
    screenUnderTest()
    expect(screen.queryByText('Game over')).toBeNull()
    expect(screen.getByText('Round 2')).toBeTruthy()
})

test('the title is only "Round N": no cards count, no dealer line, no next player, no settings button', () => {
    screenUnderTest()
    expect(document.querySelector('.gsTitle')?.textContent).toBe('Round 2')
    expect(screen.queryByText(/deals|next:/)).toBeNull()
    expect(screen.queryByRole('button', {name: 'Settings'})).toBeNull()
})

test('the first column shows the cards and the first two characters of the dealer, and no R1 labels', () => {
    screenUnderTest()
    const first = Array.from(document.querySelectorAll('.gsGrid .gsRn')).map(e => e.textContent)
    expect(first).toEqual(['1An', '2Be', '3Cy', '2An'])
    expect(screen.queryByText(/^R\d/)).toBeNull()
})

test('the dealer tag is two whole characters (Greek, accents) and nothing under the cards without a dealer', () => {
    const saved = [mockHook.playerNames, mockHook.dealerAndCards] as const
    mockHook.playerNames = [{id: 1, username: 'Μαρίλη'}, {id: 2, username: 'Éa'}, {id: 3, username: '😀😀x'}]
    mockHook.dealerAndCards = [1, 2, 3].map((roundno) => ({roundno, cards: roundno, dealerplayer: String(roundno)}))
    const view = screenUnderTest()
    expect(Array.from(document.querySelectorAll('.gsGrid .gsRn')).map(e => e.textContent)).toEqual(['1Μα', '2Éa', '3😀😀'])
    view.unmount()
    mockHook.dealerAndCards = [1, 2].map((roundno) => ({roundno, cards: roundno, dealerplayer: null as unknown as string}))
    screenUnderTest()
    expect(Array.from(document.querySelectorAll('.gsGrid .gsRn')).map(e => e.textContent)).toEqual(['1', '2'])
    expect(screen.getByText(/No dealer set/)).toBeTruthy()
    ;[mockHook.playerNames, mockHook.dealerAndCards] = saved as unknown as [typeof mockHook.playerNames, typeof mockHook.dealerAndCards]
})

test('a game that is not found says so', () => {
    mockHook.problem = 'missing'
    screenUnderTest()
    expect(screen.getByRole('alert').textContent).toMatch(/not found/)
    mockHook.problem = null
})

test('the top bar has a Menu button to the main menu in place of Back, and the other buttons stay', () => {
    screenUnderTest()
    expect(screen.getByRole('link', {name: 'Menu'}).getAttribute('href')).toBe('/')
    expect(screen.queryByRole('link', {name: /back/i})).toBeNull()
    expect(document.querySelectorAll('.gsBar .gsIb').length).toBe(4) // menu, autoplay, undo, end game (plus the settings button)
})
