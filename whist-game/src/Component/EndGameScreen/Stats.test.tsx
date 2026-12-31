import {ChakraProvider} from "@chakra-ui/react";
import {act, fireEvent, render, screen} from "@testing-library/react";
import {MemoryRouter, Route, Routes, useLocation, useNavigate} from "react-router-dom";
import {buildRounds} from "../../Utils/gameStats";
import {Stats} from "./Stats";

const names = ['Ann', 'Ben']
const mk = (calls: number[], tricks: number[]) => buildRounds('player1',
    calls.map((p, i) => ({roundno: i + 1, player1: p})), tricks.map((p, i) => ({roundno: i + 1, player1: p})))
const mockData = {status: 'ready' as const, gameId: 4, playerIds: [11, 12], dealerRows: [], names, playerRounds: [mk([1, 2], [1, 2]), mk([0, 1], [1, 1])]}
const mockReload = jest.fn()
// the radar and the score race pull in d3, which is ESM-only and not what is under test here
jest.mock("./SkillShape", () => ({SkillShape: () => null}))
jest.mock("./Visuals/Insights/ScoreRace", () => ({ScoreRace: () => null}))
jest.mock("./useStatsData", () => ({useStatsData: () => ({data: mockData, reload: mockReload})}))

beforeAll(() => {
    window.matchMedia = window.matchMedia || ((q: string) => ({matches: false, media: q, addListener: jest.fn(), removeListener: jest.fn(),
        addEventListener: jest.fn(), removeEventListener: jest.fn(), onchange: null, dispatchEvent: jest.fn()}) as any)
})

let nav: ReturnType<typeof useNavigate>
const Where = () => { nav = useNavigate(); return <div data-testid={'where'}>{useLocation().pathname}</div> }
const renderAt = (path: string) => render(
    <ChakraProvider><MemoryRouter initialEntries={[path]}>
        <Where/>
        <Routes><Route path="/stats/:gameId/:player?" element={<Stats/>}/></Routes>
    </MemoryRouter></ChakraProvider>)

test('choosing a player changes the address without reloading the data, and the address picks the player', () => {
    renderAt('/stats/4')
    fireEvent.click(screen.getByRole('tab', {name: 'Players'}))
    fireEvent.click(screen.getByRole('button', {name: /Ben/}))
    expect(screen.getByTestId('where').textContent).toBe('/stats/4/Ben')
    expect(screen.getByRole('heading', {name: 'Ben'})).toBeTruthy()
    expect(mockReload).not.toHaveBeenCalled() // same route element: nothing reloaded or remounted
    // Back / Forward style navigation to another player is followed by the page
    act(() => nav('/stats/4/Ann'))
    expect(screen.getByRole('heading', {name: 'Ann'})).toBeTruthy()
})

test('/stats/:gameId/:player opens the Players tab on that player', () => {
    renderAt('/stats/4/Ben')
    expect(screen.getByRole('heading', {name: 'Ben'})).toBeTruthy()
})

test('the menu icon (not a back arrow) goes to the main menu, and there is no settings button', () => {
    render(
        <ChakraProvider><MemoryRouter initialEntries={['/endGame/4', '/stats/4']} initialIndex={1}>
            <Where/>
            <Routes><Route path="/stats/:gameId/:player?" element={<Stats/>}/><Route path="*" element={<p>elsewhere</p>}/></Routes>
        </MemoryRouter></ChakraProvider>)
    expect(screen.queryByRole('link', {name: 'Back'})).toBeNull()
    expect(screen.queryByRole('button', {name: 'Settings'})).toBeNull()
    fireEvent.click(screen.getByRole('link', {name: 'Menu'}))
    expect(screen.getByTestId('where').textContent).toBe('/')
})
