import {ChakraProvider} from "@chakra-ui/react";
import {fireEvent, render, screen, waitFor, within} from "@testing-library/react";
import {MemoryRouter, Route, Routes, useLocation} from "react-router-dom";
import {Home} from "./Home";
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

beforeEach(() => { mockUse.mockReset(); mockRematch.mockReset(); reload.mockReset() })

test('with a game in progress: four cards, the round and the leader, Players and Rules', () => {
    ready(game)
    renderHome()
    expect(screen.getByText('Pick a card')).toBeTruthy()
    expect(screen.getByRole('link', {name: /Resume/}).getAttribute('href')).toBe('/game/12')
    expect(screen.getByRole('button', {name: /New game/})).toBeTruthy()
    expect(screen.getByRole('link', {name: /History/}).getAttribute('href')).toBe('/history')
    expect(screen.getByRole('link', {name: /Statistics/}).getAttribute('href')).toBe('/stats')
    expect(screen.getByRole('link', {name: 'Players'}).getAttribute('href')).toBe('/players')
    expect(screen.getByRole('link', {name: 'Rules'}).getAttribute('href')).toBe('/rules')
    expect(screen.getByText('Round 7 of 25 · Ben leads with 52')).toBeTruthy()
    expect(screen.queryByRole('button', {name: /Rematch/})).toBeNull()
})

test('New game warns first, and "Back to my game" is the first and focused choice', async () => {
    ready(game)
    renderHome()
    fireEvent.click(screen.getByRole('button', {name: /New game/}))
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
    fireEvent.click(screen.getByRole('button', {name: /New game/}))
    fireEvent.click(await screen.findByRole('button', {name: 'Start a new game'}))
    expect((await screen.findByTestId('at')).textContent).toBe('/setup|{"replaceConfirmed":true}')
})

test.each([['finished', {finished: true, round: 25}], ['abandoned', {abandoned: true}]])(
    'with the newest game %s the Ace is Rematch, New game goes straight to setup, and the line says nothing is in progress', async (_, extra) => {
        ready({...game, ...extra})
        renderHome()
        expect(screen.queryByRole('link', {name: /Resume/})).toBeNull()
        expect(screen.getByText('No game in progress')).toBeTruthy()
        fireEvent.click(screen.getByRole('button', {name: /New game/}))
        expect((await screen.findByTestId('at')).textContent).toBe('/setup|null')
    })

test('Rematch starts a game with the same players and opens it', async () => {
    ready({...game, finished: true, round: 25})
    mockRematch.mockResolvedValue(40)
    renderHome()
    fireEvent.click(screen.getByRole('button', {name: /Rematch/}))
    expect((await screen.findByTestId('at')).textContent).toBe('/game/40|null')
    expect(mockRematch).toHaveBeenCalledWith(12)
})

test('a failed rematch says so and stays on the menu', async () => {
    ready({...game, finished: true})
    mockRematch.mockRejectedValue(new Error('down'))
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    renderHome()
    fireEvent.click(screen.getByRole('button', {name: /Rematch/}))
    expect((await screen.findByRole('alert')).textContent).toContain('Could not start the rematch')
    expect(screen.queryByTestId('at')).toBeNull()
    expect((screen.getByRole('button', {name: /Rematch/}) as HTMLButtonElement).disabled).toBe(false) // can try again
})

test('with no game at all the Ace is a dimmed Rematch and the line says "No game yet"', () => {
    ready(null)
    renderHome()
    expect((screen.getByRole('button', {name: /Rematch/}) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('No game yet')).toBeTruthy()
    expect(screen.getByRole('link', {name: /History/})).toBeTruthy() // the rest still works
    expect((screen.getByRole('button', {name: /Statistics/}) as HTMLButtonElement).disabled).toBe(true) // nothing to show statistics of
    expect(mockRematch).not.toHaveBeenCalled()
})

test('with no game New game goes straight to setup', async () => {
    ready(null)
    renderHome()
    fireEvent.click(screen.getByRole('button', {name: /New game/}))
    expect((await screen.findByTestId('at')).textContent).toBe('/setup|null')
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
    expect((screen.getByRole('button', {name: /New game/}) as HTMLButtonElement).disabled).toBe(false)
})
