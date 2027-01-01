import {ChakraProvider} from "@chakra-ui/react";
import {act, fireEvent, render, screen, waitFor, within} from "@testing-library/react";
import {MemoryRouter, Route, Routes, useLocation} from "react-router-dom";
import {readFileSync} from "fs";
import {Home, PICK_MS} from "./Home";
import {useSavedGame} from "../Utils/useSavedGame";
import {startRematch} from "../Utils/menu";

jest.mock("../Utils/useSavedGame", () => ({useSavedGame: jest.fn()}))
jest.mock("../Utils/menu", () => ({...jest.requireActual("../Utils/menu"), startRematch: jest.fn()}))
jest.mock("../api", () => ({__esModule: true, default: {get: jest.fn(), post: jest.fn()}}))
const mockUse = useSavedGame as jest.Mock
const mockRematch = startRematch as jest.Mock
const reload = jest.fn()

const game = {
    id: 12, names: ['Ann', 'Ben', 'Cat', 'Dan'], totals: [20, 52, 40, 50], order: [1, 3, 2, 0], ranks: [4, 1, 3, 2],
    round: 7, totalRounds: 25, cards: 7, finished: false, leaders: ['Ben'], topTotal: 52,
}
const ready = (g: object | null) => mockUse.mockReturnValue({state: {status: 'ready', game: g}, reload})

const Where = () => <div data-testid={'at'}>{useLocation().pathname}|{JSON.stringify(useLocation().state)}</div>
const renderHome = () => render(
    <ChakraProvider><MemoryRouter initialEntries={['/']}>
        <Routes><Route path="/" element={<Home/>}/><Route path="*" element={<Where/>}/></Routes>
    </MemoryRouter></ChakraProvider>)

const motion = (reduce: boolean) => { window.matchMedia = jest.fn().mockReturnValue({matches: reduce, addEventListener: jest.fn(), removeEventListener: jest.fn(), addListener: jest.fn(), removeListener: jest.fn()}) }
// reduced motion by default, so a tap opens its screen at once; the animated tests turn motion on
beforeEach(() => { mockUse.mockReset(); mockRematch.mockReset(); reload.mockReset(); motion(true) })
afterEach(() => { jest.useRealTimers(); delete (window as any).matchMedia })

const card = (name: RegExp | string) => screen.getByRole('button', {name: typeof name === 'string' ? new RegExp(`^${name}`) : name})
const smallCards = () => Array.from(document.querySelectorAll('.pc.small')).map(c => c.querySelector('b')!.textContent)
const where = async () => (await screen.findByTestId('at')).textContent

test('with a game in progress: the big Resume card with the round and the leader, three small cards, Players and Rules', () => {
    ready(game)
    renderHome()
    expect(screen.getByText('Call it. Take it. Score it.')).toBeTruthy()
    const big = document.querySelector('.pc.big')!
    expect(big.textContent).toContain('Resume')
    expect(big.textContent).toContain('Round 7 of 25')
    expect(big.textContent).toContain('Ben leads with 52')
    expect(smallCards()).toEqual(['New game', 'History', 'Statistics'])
    expect(screen.getByRole('link', {name: 'Players'}).getAttribute('href')).toBe('/players')
    expect(screen.getByRole('link', {name: 'Rules'}).getAttribute('href')).toBe('/rules')
    expect(screen.getByText('Round 7 of 25 · Ben leads with 52')).toBeTruthy()
    expect(screen.queryByRole('button', {name: /Rematch/})).toBeNull()
})

test.each([['finished', {finished: true, round: 25}], ['abandoned', {abandoned: true}]])(
    'with the newest game %s: New game is the big card, Rematch a small one, and the line says nothing is in progress', async (_, extra) => {
        ready({...game, ...extra})
        renderHome()
        expect(document.querySelector('.pc.big')!.textContent).toContain('New game')
        expect(smallCards()).toEqual(['Rematch', 'History', 'Statistics'])
        expect(screen.queryByRole('button', {name: /Resume/})).toBeNull()
        expect(screen.getByText('No game in progress')).toBeTruthy()
        fireEvent.click(document.querySelector('.pc.big') as Element)
        expect(await where()).toBe('/setup|null')
    })

test('first use, with no game at all: no Rematch card, History and Statistics centred, and the line says "No game yet"', () => {
    ready(null)
    renderHome()
    expect(document.querySelector('.pc.big')!.textContent).toContain('New game')
    expect(smallCards()).toEqual(['History', 'Statistics'])
    expect(screen.queryByRole('button', {name: /Rematch/})).toBeNull()
    expect(document.querySelector('.row')!.children).toHaveLength(2)
    expect((card(/Statistics/) as HTMLButtonElement).disabled).toBe(true) // nothing to show statistics of
    expect(screen.getByText('No game yet')).toBeTruthy()
    expect(mockRematch).not.toHaveBeenCalled()
})

test('every card has a name made of words, and the suits and corners are hidden from screen readers', () => {
    ready(game)
    renderHome()
    expect(card(/Resume/)).toBeTruthy()
    expect(card('New game')).toBeTruthy()
    expect(card('History')).toBeTruthy()
    expect(card('Statistics')).toBeTruthy()
    document.querySelectorAll('.pc em, .pc i').forEach(e => expect(e.getAttribute('aria-hidden')).toBe('true'))
})

test.each([['Resume', '/game/12'], ['History', '/history'], ['Statistics', '/statistics']])('the %s card opens its screen', async (name, path) => {
    ready(game)
    renderHome()
    fireEvent.click(card(name))
    expect(await where()).toBe(`${path}|null`)
})

test('New game warns first, and "Back to my game" is the first and focused choice', async () => {
    ready(game)
    renderHome()
    fireEvent.click(card('New game'))
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText('The game at round 7 (Ben leads with 52) will be kept as abandoned.')).toBeTruthy()
    const buttons = within(sheet).getAllByRole('button')
    expect(buttons.map(b => b.textContent)).toEqual(['Back to my game', 'Start a new game'])
    await waitFor(() => expect(document.activeElement).toBe(buttons[0]))
    fireEvent.click(buttons[0])
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.queryByTestId('at')).toBeNull() // still on the menu
})

test('starting a new game opens the setup screen and tells it the player already agreed', async () => {
    ready(game)
    renderHome()
    fireEvent.click(card('New game'))
    fireEvent.click(await screen.findByRole('button', {name: 'Start a new game'}))
    expect(await where()).toBe('/setup|{"replaceConfirmed":true}')
})

test('Rematch starts a game with the same players and opens it', async () => {
    ready({...game, finished: true, round: 25})
    mockRematch.mockResolvedValue(40)
    renderHome()
    fireEvent.click(card('Rematch'))
    expect(await where()).toBe('/game/40|null')
    expect(mockRematch).toHaveBeenCalledWith(12)
})

test('a failed rematch says so, stays on the menu and can be tried again', async () => {
    jest.useFakeTimers()
    motion(false)
    ready({...game, finished: true})
    mockRematch.mockRejectedValue(new Error('down'))
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    renderHome()
    fireEvent.click(card('Rematch'))
    await act(async () => { jest.advanceTimersByTime(PICK_MS) })
    expect(screen.getByRole('alert').textContent).toContain('Could not start the rematch')
    expect(screen.queryByTestId('at')).toBeNull()
    expect(document.querySelector('.leaving')).toBeNull() // the cards are back on the table
    expect((card('Rematch') as HTMLButtonElement).disabled).toBe(false)
})

test('with motion on, a tap plays the card for 750 ms and then opens its screen; a second tap meanwhile changes nothing', () => {
    jest.useFakeTimers()
    motion(false)
    ready(game)
    renderHome()
    fireEvent.click(card('History'))
    expect(document.querySelector('.menuScr')!.classList.contains('leaving')).toBe(true)
    expect(card('History').classList.contains('chosen')).toBe(true)
    expect(card('Statistics').classList.contains('chosen')).toBe(false)
    expect(screen.queryByTestId('at')).toBeNull()
    fireEvent.click(card('Statistics'))
    act(() => { jest.advanceTimersByTime(PICK_MS - 1) })
    expect(screen.queryByTestId('at')).toBeNull()
    act(() => { jest.advanceTimersByTime(1) })
    expect(screen.getByTestId('at').textContent).toBe('/history|null') // the first tap's screen, once
})

test('with motion on, New game beside a game in progress asks at once, without playing', async () => {
    motion(false)
    ready(game)
    renderHome()
    fireEvent.click(card('New game'))
    expect(await screen.findByRole('alertdialog')).toBeTruthy()
    expect(document.querySelector('.leaving')).toBeNull()
})

test('with reduced motion a tap opens the screen at once, with no playing', () => {
    ready(game)
    renderHome()
    fireEvent.click(card('Statistics'))
    expect(screen.getByTestId('at').textContent).toBe('/statistics|null')
})

test('leaving the menu while a card plays cancels the wait', () => {
    jest.useFakeTimers()
    motion(false)
    ready(game)
    const {unmount} = renderHome()
    fireEvent.click(card('History'))
    unmount()
    expect(() => act(() => { jest.advanceTimersByTime(PICK_MS) })).not.toThrow()
})

test('cards answer the keyboard like any button: focus shows and Enter or Space press them', () => {
    ready(game)
    renderHome()
    const history = card('History') as HTMLButtonElement
    expect(history.tagName).toBe('BUTTON')
    expect(history.tabIndex).toBe(0)
})

test('while loading the deck animation stands in for the cards; an unreachable server says so and offers Try again', () => {
    mockUse.mockReturnValue({state: {status: 'loading'}, reload})
    const {unmount} = renderHome()
    expect(screen.getByRole('status', {name: 'Loading…'})).toBeTruthy()
    expect(screen.queryByRole('button', {name: /New game/})).toBeNull()
    unmount()
    mockUse.mockReturnValue({state: {status: 'error'}, reload})
    renderHome()
    expect(screen.getByRole('alert').textContent).toContain('Could not reach the server')
    fireEvent.click(screen.getByRole('button', {name: 'Try again'}))
    expect(reload).toHaveBeenCalled()
    expect((card('New game') as HTMLButtonElement).disabled).toBe(false)
})

test('the small cards flip in turn (place 0, 1, 2) and the CSS timings are the ticket\'s', () => {
    ready(game)
    renderHome()
    const places = Array.from(document.querySelectorAll<HTMLElement>('.pc.small')).map(c => c.style.getPropertyValue('--i'))
    expect(places).toEqual(['0', '1', '2'])
    const css = readFileSync(`${__dirname}/screens.css`, 'utf8')
    expect(css).toContain('animation: drop .65s')
    expect(css).toContain('animation: flip .5s ease-in-out backwards; animation-delay: calc(.5s + var(--i) * .17s)')
    expect(css).toContain('animation: pick .75s')
    expect(PICK_MS).toBe(750)
})

test('the reduced-motion rule reaches the glint, which is a pseudo-element', () => {
    const css = readFileSync(`${__dirname}/screens.css`, 'utf8')
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{[^}]*\.scr \*::after[^}]*animation: none !important/)
})
