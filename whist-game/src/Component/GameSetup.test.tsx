import {ChakraProvider} from "@chakra-ui/react";
import {act, fireEvent, render, screen, waitFor, within} from "@testing-library/react";
import {MemoryRouter, Route, Routes, useLocation, useNavigate} from "react-router-dom";
import {GameSetup, REPLACE_CONFIRMED} from "./GameSetup";
import {startGame} from "../Utils/startGame";
import {loadSavedGame} from "../Utils/savedGame";
import {getRecentPlayers, rememberPlayers} from "../Utils/recentPlayers";

jest.mock("../Utils/startGame", () => ({startGame: jest.fn(), DEALER_NOT_SET: 'dealer'}))
jest.mock("../Utils/recentPlayers", () => ({getRecentPlayers: jest.fn(), rememberPlayers: jest.fn()}))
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

const mockStart = startGame as jest.Mock
const mockSaved = loadSavedGame as jest.Mock

beforeEach(() => {
    mockStart.mockReset().mockResolvedValue(undefined)
    mockSaved.mockReset().mockResolvedValue(null)
    ;(getRecentPlayers as jest.Mock).mockReset().mockResolvedValue(['Zed', 'Yan'])
    ;(rememberPlayers as jest.Mock).mockReset().mockResolvedValue(undefined)
})

const savedGame = {
    names: ['Ben', 'Dan'], totals: [52, 50], order: [0, 1], round: 7, totalRounds: 25, cards: 7, finished: false,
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
        <Routes><Route path="/setup" element={<GameSetup/>}/><Route path="/game" element={<div>the game</div>}/></Routes>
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

test('Start sends the players in seating order with the chosen dealer, remembers them and opens the game', async () => {
    renderSetup(REPLACE_CONFIRMED)
    ;['Ann', 'Ben', 'Cat'].forEach(addName)
    fireEvent.click(screen.getByRole('button', {name: 'Ben deals first'}))
    fireEvent.click(screen.getByRole('button', {name: 'Start · Ben deals first'}))
    await screen.findByText('the game')
    expect(mockStart).toHaveBeenCalledWith(['Ann', 'Ben', 'Cat'], 1)
    expect(rememberPlayers).toHaveBeenCalledWith(['Ann', 'Ben', 'Cat'])
    expect(mockSaved).not.toHaveBeenCalled() // Home already asked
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

test('a first dealer that could not be set is said plainly, and the list stays', async () => {
    mockStart.mockRejectedValueOnce(Object.assign(new Error('down'), {stage: 'dealer'}))
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    renderSetup(REPLACE_CONFIRMED)
    ;['Ann', 'Ben'].forEach(addName)
    fireEvent.click(screen.getByRole('button', {name: /^Start/}))
    expect(await screen.findByText(/first dealer could not be set/)).toBeTruthy()
    expect(seats()).toEqual(['Ann', 'Ben'])
})

test('after only the dealer failed, Start again does not ask about the game this screen just made', async () => {
    mockSaved.mockResolvedValue(null)
    mockStart.mockRejectedValueOnce(Object.assign(new Error('down'), {stage: 'dealer'})).mockResolvedValue(undefined)
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    renderSetup() // opened directly, so the first Start looks for a saved game
    ;['Ann', 'Ben'].forEach(addName)
    fireEvent.click(screen.getByRole('button', {name: /^Start/}))
    await screen.findByText(/first dealer could not be set/)
    fireEvent.click(screen.getByRole('button', {name: /^Start/}))
    await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(2))
    expect(mockSaved).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alertdialog')).toBeNull()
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

test('opened directly with a saved game, Start asks first; keep leaves it alone, erase starts', async () => {
    mockSaved.mockResolvedValue(savedGame)
    renderSetup()
    ;['Ann', 'Ben'].forEach(addName)
    fireEvent.click(screen.getByRole('button', {name: /^Start/}))
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText("The game at round 7 (Ben leads with 52) will be erased. This can't be undone.")).toBeTruthy()
    expect(within(sheet).getAllByRole('button')[0].textContent).toBe('Keep my game') // first
    expect(mockStart).not.toHaveBeenCalled()
    fireEvent.click(within(sheet).getByRole('button', {name: 'Keep my game'}))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(mockStart).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', {name: /^Start/}))
    fireEvent.click(await screen.findByRole('button', {name: 'Erase it and start new'}))
    await screen.findByText('the game')
    expect(mockStart).toHaveBeenCalledWith(['Ann', 'Ben'], 0)
})
