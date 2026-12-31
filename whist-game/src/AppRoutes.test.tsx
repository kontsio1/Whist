import {render, screen} from "@testing-library/react";
import {MemoryRouter, Route, Routes, useNavigate} from "react-router-dom";
import {useEffect} from "react";
import {AppRoutes} from "./AppRoutes";
import {GoToLatestGame} from "./Component/GoToLatestGame";
import {getLatestGame} from "./Utils/gamesApi";
import {problemOf, useGameId} from "./Utils/useGameId";

jest.mock("./Utils/gamesApi", () => ({getLatestGame: jest.fn()}))

let mounts = 0
// screens that only count how often they are opened and show the game in the address
jest.mock("./Component/GameScreen/GameScreen", () => {
    const {useParams} = require("react-router-dom")
    const React = require("react")
    return {GameScreen: () => {
        const {gameId} = useParams()
        React.useEffect(() => { mounts += 1 }, [])
        return <p>game screen {gameId}</p>
    }}
})
jest.mock("./Component/Home", () => ({Home: () => <p>home screen</p>}))
jest.mock("./Component/EndGameScreen/EndGame", () => ({EndGame: () => <p>end screen</p>}))
jest.mock("./Component/EndGameScreen/Stats", () => ({Stats: () => <p>stats screen</p>}))
jest.mock("./Component/Autoplay/AutoplayScreen", () => ({AutoplayScreen: () => <p>autoplay screen</p>}))
jest.mock("./Component/GameSetup", () => ({GameSetup: () => <p>setup screen</p>}))
jest.mock("./Component/Rules", () => ({Rules: () => <p>rules screen</p>}))

beforeEach(() => {
    mounts = 0
    ;(getLatestGame as jest.Mock).mockReset()
})

const IdProbe = () => <p>id: {String(useGameId())}</p>
const probe = (path: string) => {
    render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/game/:gameId" element={<IdProbe/>}/></Routes></MemoryRouter>)
}

it.each([['12', 'id: 12'], ['1', 'id: 1'], ['abc', 'id: null'], ['0', 'id: null'], ['-3', 'id: null'], ['1.5', 'id: null'],
    ['01', 'id: null'], ['12345678901', 'id: null']])('reads /game/%s as %s', (id, shown) => {
    probe(`/game/${id}`)
    expect(screen.getByText(shown)).toBeInTheDocument()
})

it('tells a game that is not there from a server that cannot be reached', () => {
    expect(problemOf({response: {status: 404}})).toBe('missing')
    expect(problemOf({response: {status: 400}})).toBe('missing')
    expect(problemOf({response: {status: 500}})).toBe('unreachable')
    expect(problemOf(new Error('Network Error'))).toBe('unreachable')
})

const goFrom = (screenName: 'game' | 'stats' | 'endGame' | 'autoplay') => render(
    <MemoryRouter initialEntries={['/start']}>
        <Routes>
            <Route path="/start" element={<GoToLatestGame screen={screenName}/>}/>
            <Route path="/" element={<p>home screen</p>}/>
            <Route path="/:screen/:gameId" element={<p>at {screenName} game</p>}/>
        </Routes>
    </MemoryRouter>)

it('sends a bare address to the newest game', async () => {
    ;(getLatestGame as jest.Mock).mockResolvedValue({id: 7})
    goFrom('stats')
    expect(await screen.findByText('at stats game')).toBeInTheDocument()
})

it('goes home when the server holds no game', async () => {
    ;(getLatestGame as jest.Mock).mockResolvedValue(null)
    goFrom('game')
    expect(await screen.findByText('home screen')).toBeInTheDocument()
})

it('goes home when the server cannot be reached', async () => {
    ;(getLatestGame as jest.Mock).mockRejectedValue(new Error('Network Error'))
    goFrom('endGame')
    expect(await screen.findByText('home screen')).toBeInTheDocument()
})

const ToNext = () => {
    const navigate = useNavigate()
    useEffect(() => { navigate('/game/6') }, [navigate])
    return null
}

it('opens the game screen afresh when a rematch moves from one game to the next', async () => {
    render(<MemoryRouter initialEntries={['/game/5']}><AppRoutes/><ToNext/></MemoryRouter>)
    expect(await screen.findByText('game screen 6')).toBeInTheDocument()
    expect(mounts).toBe(2) // game 5, then game 6 mounted anew, not carried over
})
