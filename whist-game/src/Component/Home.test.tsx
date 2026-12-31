import {ChakraProvider} from "@chakra-ui/react";
import {fireEvent, render, screen, waitFor, within} from "@testing-library/react";
import {MemoryRouter, Route, Routes, useLocation} from "react-router-dom";
import {Home} from "./Home";
import {useSavedGame} from "../Utils/useSavedGame";

jest.mock("../Utils/useSavedGame", () => ({useSavedGame: jest.fn()}))
jest.mock("../api", () => ({__esModule: true, default: {get: jest.fn(), post: jest.fn()}}))
const mockUse = useSavedGame as jest.Mock
const reload = jest.fn()

const game = {
    names: ['Ann', 'Ben', 'Cat', 'Dan'], totals: [20, 52, 40, 50], order: [1, 3, 2, 0], ranks: [4, 1, 3, 2],
    round: 7, totalRounds: 25, cards: 7, finished: false, leaders: ['Ben'], topTotal: 52, incomplete: false,
}
const ready = (g: object | null) => mockUse.mockReturnValue({state: {status: 'ready', game: g}, reload})

const Where = () => <div data-testid={'at'}>{useLocation().pathname}|{JSON.stringify(useLocation().state)}</div>
const renderHome = () => render(
    <ChakraProvider><MemoryRouter initialEntries={['/']}>
        <Routes><Route path="/" element={<Home/>}/><Route path="*" element={<Where/>}/></Routes>
    </MemoryRouter></ChakraProvider>)

beforeEach(() => { mockUse.mockReset(); reload.mockReset() })

test('with a game in progress the card shows the round, the cards and the standings, best first', () => {
    ready(game)
    renderHome()
    expect(screen.getByText('Round 7 of 25 · 7 cards')).toBeTruthy()
    const rows = Array.from(document.querySelectorAll('.resume .li')).map(r => r.textContent)
    expect(rows).toEqual(['1BBen52', '2DDan50', '3CCat40', '4AAnn20'])
    const resume = screen.getByRole('link', {name: 'Resume game'})
    expect(resume.getAttribute('href')).toBe('/game')
    expect(screen.getByRole('button', {name: 'New game'}).className).toContain('sec') // not the main button
    expect(screen.getByRole('link', {name: 'Statistics'}).getAttribute('href')).toBe('/stats')
    expect(screen.getByRole('link', {name: 'Rules'}).getAttribute('href')).toBe('/rules')
})

test('a game with no dealer table cannot be resumed: no Resume, New game is the main button, the sheet says what is lost', async () => {
    ready({...game, incomplete: true})
    renderHome()
    expect(screen.queryByRole('link', {name: 'Resume game'})).toBeNull()
    expect(screen.getByText(/not set up completely/)).toBeTruthy()
    const nw = screen.getByRole('button', {name: 'New game'})
    expect(nw.className).toContain('pri')
    fireEvent.click(nw)
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText(/not set up completely \(4 players\) will be erased/)).toBeTruthy()
})

test('one card is said in the singular', () => {
    ready({...game, round: 1, cards: 1})
    renderHome()
    expect(screen.getByText('Round 1 of 25 · 1 card')).toBeTruthy()
})

test('New game warns first, and "Keep my game" is the first and focused choice', async () => {
    ready(game)
    renderHome()
    fireEvent.click(screen.getByRole('button', {name: 'New game'}))
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText("The game at round 7 (Ben leads with 52) will be erased. This can't be undone.")).toBeTruthy()
    const buttons = within(sheet).getAllByRole('button')
    expect(buttons.map(b => b.textContent)).toEqual(['Keep my game', 'Erase it and start new'])
    await waitFor(() => expect(document.activeElement).toBe(buttons[0]))
    fireEvent.click(buttons[0])
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.queryByTestId('at')).toBeNull() // still on Home
})

test('erasing opens the setup screen and tells it the player already agreed', async () => {
    ready(game)
    renderHome()
    fireEvent.click(screen.getByRole('button', {name: 'New game'}))
    fireEvent.click(await screen.findByRole('button', {name: 'Erase it and start new'}))
    expect((await screen.findByTestId('at')).textContent).toBe('/setup|{"replaceConfirmed":true}')
})

test('without a game: the empty state, New game as the main button, straight to setup', async () => {
    ready(null)
    renderHome()
    expect(screen.getByText(/No game in progress/)).toBeTruthy()
    expect(screen.queryByRole('link', {name: 'Resume game'})).toBeNull()
    const button = screen.getByRole('button', {name: 'New game'})
    expect(button.className).toContain('pri')
    fireEvent.click(button)
    expect((await screen.findByTestId('at')).textContent).toBe('/setup|null')
})

test('a finished game links to the result and says who won', () => {
    ready({...game, finished: true, round: 25})
    renderHome()
    expect(screen.getByText('Game finished')).toBeTruthy()
    expect(screen.getByText('Ben won with 52')).toBeTruthy()
    expect(screen.getByRole('link', {name: 'See the result'}).getAttribute('href')).toBe('/endGame')
})

test('loading disables New game; an unreachable server says so and offers Try again', () => {
    mockUse.mockReturnValue({state: {status: 'loading'}, reload})
    const {unmount} = renderHome()
    expect((screen.getByRole('button', {name: 'New game'}) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('status')).toBeTruthy()
    unmount()
    mockUse.mockReturnValue({state: {status: 'error'}, reload})
    renderHome()
    expect(screen.getByRole('alert').textContent).toContain('Could not reach the server')
    fireEvent.click(screen.getByRole('button', {name: 'Try again'}))
    expect(reload).toHaveBeenCalled()
    expect((screen.getByRole('button', {name: 'New game'}) as HTMLButtonElement).disabled).toBe(false)
})
