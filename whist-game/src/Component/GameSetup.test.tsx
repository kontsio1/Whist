import {ChakraProvider} from "@chakra-ui/react";
import {act, fireEvent, render, screen, waitFor, within} from "@testing-library/react";
import {MemoryRouter, Route, Routes, useLocation, useNavigate} from "react-router-dom";
import {GameSetup, REPLACE_CONFIRMED} from "./GameSetup";
import {createGame} from "../Utils/gamesApi";
import {loadSavedGame} from "../Utils/savedGame";
import {getKnownPlayers} from "../Utils/recentPlayers";

jest.mock("../Utils/gamesApi", () => ({createGame: jest.fn()}))
jest.mock("../Utils/recentPlayers", () => ({getKnownPlayers: jest.fn(), KEEP: 12}))
jest.mock("../Utils/savedGame", () => ({
    ...jest.requireActual("../Utils/savedGame"), loadSavedGame: jest.fn(),
}))
jest.mock("../api", () => ({__esModule: true, default: {get: jest.fn(), post: jest.fn()}}))

// jsdom has no PointerEvent, and the drag reads clientY from it
beforeAll(() => {
    if (!(window as any).PointerEvent) {
        (window as any).PointerEvent = class extends MouseEvent {
            pointerId: number
            constructor(type: string, init: any = {}) { super(type, init); this.pointerId = init.pointerId ?? 0 }
        }
    }
})

const mockStart = createGame as jest.Mock
const mockSaved = loadSavedGame as jest.Mock

beforeEach(() => {
    mockStart.mockReset().mockResolvedValue({id: 31})
    mockSaved.mockReset().mockResolvedValue(null)
    ;(getKnownPlayers as jest.Mock).mockReset().mockResolvedValue([{id: 8, name: 'Zed', gamesPlayed: 3}, {id: 9, name: 'Yan', gamesPlayed: 1}])
})

const savedGame = {
    id: 3, names: ['Ben', 'Dan'], totals: [52, 50], order: [0, 1], round: 7, totalRounds: 25, cards: 7, finished: false,
    leaders: ['Ben'], topTotal: 52,
}

let mockNav: ReturnType<typeof useNavigate>
const Probe = () => {
    mockNav = useNavigate()
    return <div data-testid={'state'}>{JSON.stringify(useLocation().state)}</div>
}
const renderSetup = (state?: object) => render(
    <ChakraProvider><MemoryRouter initialEntries={[{pathname: '/setup', state}]}>
        <Probe/>
        <Routes><Route path="/setup" element={<GameSetup/>}/><Route path="/game/:gameId" element={<div>the game</div>}/></Routes>
    </MemoryRouter></ChakraProvider>)

const addName = (name: string) => {
    fireEvent.change(screen.getByLabelText('player name'), {target: {value: name}})
    fireEvent.click(screen.getByRole('button', {name: 'Add'}))
}
// the D buttons are the only ones with aria-pressed; the Start button's text also says "deals first"
const seats = () => screen.queryAllByRole('button', {pressed: undefined}).filter(b => b.hasAttribute('aria-pressed'))
    .map(b => b.getAttribute('aria-label')!.replace(' deals first', ''))

test('starts empty and needs two players before Start works', () => {
    renderSetup()
    const start = screen.getByRole('button', {name: 'Add at least 2 players'}) as HTMLButtonElement
    expect(start.disabled).toBe(true)
    addName('Ann')
    expect((screen.getByRole('button', {name: 'Add at least 2 players'}) as HTMLButtonElement).disabled).toBe(true)
    addName('Ben')
    expect((screen.getByRole('button', {name: 'Start · Ann deals first'}) as HTMLButtonElement).disabled).toBe(false)
})

test('refuses a duplicate (any case), an empty name and a seventh player, with a message', () => {
    renderSetup()
    addName('Ann')
    addName('ann')
    expect(screen.getByRole('alert').textContent).toBe('ann is already playing.')
    expect(seats()).toEqual(['Ann'])
    addName('  ')
    expect(screen.getAllByRole('alert')[0].textContent).toBe('Type a name first.')
    ;['B', 'C', 'D', 'E', 'F'].forEach(addName)
    expect(seats()).toHaveLength(6)
    expect((screen.getByLabelText('player name') as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByRole('button', {name: 'Add'}) as HTMLButtonElement).disabled).toBe(true)
})

test('typing past 20 characters keeps 20 and says why', () => {
    renderSetup()
    fireEvent.change(screen.getByLabelText('player name'), {target: {value: 'x'.repeat(25)}})
    expect((screen.getByLabelText('player name') as HTMLInputElement).value).toBe('x'.repeat(20))
    expect(screen.getAllByRole('alert')[0].textContent).toBe('Names can be up to 20 characters.')
})

test('the dealer button, the arrows and remove change the list; Start names the dealer', () => {
    renderSetup()
    ;['Ann', 'Ben', 'Cat'].forEach(addName)
    fireEvent.click(screen.getByRole('button', {name: 'Cat deals first'}))
    expect(screen.getByRole('button', {name: 'Start · Cat deals first'})).toBeTruthy()
    fireEvent.click(screen.getByRole('button', {name: 'move Cat up'}))
    expect(seats()).toEqual(['Ann', 'Cat', 'Ben'])
    expect(screen.getByRole('button', {name: 'Cat deals first'}).getAttribute('aria-pressed')).toBe('true') // still the dealer
    expect((screen.getByRole('button', {name: 'move Ann up'}) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', {name: 'move Ben down'}) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', {name: 'remove Cat'}))
    expect(seats()).toEqual(['Ann', 'Ben'])
    expect(screen.getByRole('button', {name: 'Start · Ben deals first'})).toBeTruthy()
})

test('recent players are chips that add the player, and disappear once seated', async () => {
    renderSetup()
    fireEvent.click(await screen.findByRole('button', {name: '+ Zed'}))
    expect(seats()).toEqual(['Zed'])
    expect(screen.queryByRole('button', {name: '+ Zed'})).toBeNull()
    expect(screen.getByRole('button', {name: '+ Yan'})).toBeTruthy()
})

test('Start sends the players in seating order (known ones by id, new ones by name) and the dealer, and opens the game', async () => {
    renderSetup(REPLACE_CONFIRMED)
    fireEvent.click(await screen.findByRole('button', {name: '+ Zed'}))
    ;['Ann', ' yan '].forEach(addName) // Yan is a known player typed with other case and spaces
    fireEvent.click(screen.getByRole('button', {name: 'Ann deals first'}))
    fireEvent.click(screen.getByRole('button', {name: 'Start · Ann deals first'}))
    await screen.findByText('the game')
    expect(mockStart).toHaveBeenCalledWith([8, 'Ann', 9], 2)
    expect(mockSaved).not.toHaveBeenCalled() // Home already asked
})

test('a refusal by the server is shown in the app\'s own words, and the list stays', async () => {
    mockStart.mockRejectedValueOnce({response: {status: 400, data: {msg: 'The same player cannot sit twice in one game'}}})
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    renderSetup(REPLACE_CONFIRMED)
    ;['Ann', 'Ben'].forEach(addName)
    fireEvent.click(screen.getByRole('button', {name: /^Start/}))
    expect(await screen.findByText('The same player cannot sit twice in one game.')).toBeTruthy()
    expect(seats()).toEqual(['Ann', 'Ben'])
})

test('a refusal the app does not know is never printed in the server\'s words', async () => {
    mockStart.mockRejectedValueOnce({response: {status: 400, data: {msg: 'Player names must be different'}}})
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    renderSetup(REPLACE_CONFIRMED)
    ;['Ann', 'Ben'].forEach(addName)
    fireEvent.click(screen.getByRole('button', {name: /^Start/}))
    expect(await screen.findByText(/Could not start the game/)).toBeTruthy()
    expect(screen.queryByText('Player names must be different')).toBeNull()
})

test('the confirmation from Home is used once: it is removed from the history entry, so Back or a reload asks again', async () => {
    renderSetup(REPLACE_CONFIRMED)
    await waitFor(() => expect(screen.getByTestId('state').textContent).toBe('null'))
    ;['Ann', 'Ben'].forEach(addName)
    fireEvent.click(screen.getByRole('button', {name: /^Start/}))
    await screen.findByText('the game') // the game started without asking: Home had asked
    // Back to the setup entry: it no longer carries the confirmation, so Start now asks about the game just started
    mockSaved.mockResolvedValue(savedGame)
    act(() => mockNav(-1))
    await screen.findByLabelText('player name')
    ;['Cy', 'Di'].forEach(addName)
    fireEvent.click(screen.getByRole('button', {name: /^Start/}))
    expect(await screen.findByRole('alertdialog')).toBeTruthy()
    expect(mockStart).toHaveBeenCalledTimes(1)
})

test('dragging a row by its handle moves it to the seat it is dropped on', () => {
    renderSetup()
    ;['Ann', 'Ben', 'Cat'].forEach(addName)
    const grips = document.querySelectorAll('.grip')
    // jsdom has no layout (rows are 0 px tall), so one row is the 6 px gap: 12 px down is two seats
    fireEvent.pointerDown(grips[0], {pointerId: 1, clientY: 100})
    fireEvent.pointerMove(grips[0], {pointerId: 1, clientY: 106})
    fireEvent.pointerUp(grips[0], {pointerId: 1, clientY: 112})
    expect(seats()).toEqual(['Ben', 'Cat', 'Ann'])
})

test('a failed start keeps the list and says so', async () => {
    mockStart.mockRejectedValueOnce(new Error('down'))
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    renderSetup(REPLACE_CONFIRMED)
    ;['Ann', 'Ben'].forEach(addName)
    fireEvent.click(screen.getByRole('button', {name: /^Start/}))
    expect(await screen.findByText(/Could not start the game/)).toBeTruthy()
    expect(seats()).toEqual(['Ann', 'Ben'])
    expect((screen.getByRole('button', {name: /^Start/}) as HTMLButtonElement).disabled).toBe(false)
})

test('opened directly, a server that cannot be asked about a saved game stops the start', async () => {
    mockSaved.mockRejectedValue(new Error('down'))
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    renderSetup()
    ;['Ann', 'Ben'].forEach(addName)
    fireEvent.click(screen.getByRole('button', {name: /^Start/}))
    expect(await screen.findByText(/Could not start the game/)).toBeTruthy()
    expect(mockStart).not.toHaveBeenCalled()
})

test('opened directly with a game in progress, Start asks first; back leaves it alone, start goes ahead', async () => {
    mockSaved.mockResolvedValue(savedGame)
    renderSetup()
    ;['Ann', 'Ben'].forEach(addName)
    fireEvent.click(screen.getByRole('button', {name: /^Start/}))
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText('The game at round 7 (Ben leads with 52) will be kept as abandoned.')).toBeTruthy()
    expect(within(sheet).getAllByRole('button')[0].textContent).toBe('Back to my game') // first
    expect(mockStart).not.toHaveBeenCalled()
    fireEvent.click(within(sheet).getByRole('button', {name: 'Back to my game'}))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(mockStart).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', {name: /^Start/}))
    fireEvent.click(await screen.findByRole('button', {name: 'Start a new game'}))
    await screen.findByText('the game')
    expect(mockStart).toHaveBeenCalledWith(['Ann', 'Ben'], 1)
})

test('opened directly after an abandoned game, Start does not ask either: it is already kept', async () => {
    mockSaved.mockResolvedValue({...savedGame, abandoned: true})
    renderSetup()
    ;['Ann', 'Ben'].forEach(addName)
    fireEvent.click(screen.getByRole('button', {name: /^Start/}))
    await screen.findByText('the game')
    expect(screen.queryByRole('alertdialog')).toBeNull()
})

test('opened directly after a finished game, Start does not ask: nothing is lost', async () => {
    mockSaved.mockResolvedValue({...savedGame, finished: true})
    renderSetup()
    ;['Ann', 'Ben'].forEach(addName)
    fireEvent.click(screen.getByRole('button', {name: /^Start/}))
    await screen.findByText('the game')
    expect(screen.queryByRole('alertdialog')).toBeNull()
})

test('the menu icon (not a back arrow) goes to the main menu, and there is no settings button', () => {
    render(<ChakraProvider><MemoryRouter initialEntries={['/setup']}><GameSetup/></MemoryRouter></ChakraProvider>)
    expect(screen.getByRole('link', {name: 'Menu'}).getAttribute('href')).toBe('/')
    expect(screen.queryByRole('button', {name: 'Settings'})).toBeNull()
})
