import {ChakraProvider} from "@chakra-ui/react";
import React from "react";
import {act, fireEvent, render, screen, waitFor} from "@testing-library/react";
import {MemoryRouter, Route, Routes} from "react-router-dom";
import api from "../../api";
import {showError} from "../../Utils/errorToast";
import {GameScreen} from "./GameScreen";
import {loadCareerGames} from "../../Utils/careerData";
import {GameRows} from "../../Utils/gamesApi";

// The achievement card on the game table, with the real useGameData and a server stand-in whose saves finish only when
// the test says so. Ann's 10th call of 0 made (9 before: 8 in an earlier game, 1 in round 1) is bronze Zen master.
jest.mock("../../api", () => ({__esModule: true, default: {get: jest.fn(), post: jest.fn()}}))
jest.mock("../../Utils/errorToast", () => ({showError: jest.fn()}))
jest.mock("../../Utils/careerData", () => ({loadCareerGames: jest.fn()}))
const mockApi = api as unknown as { get: jest.Mock, post: jest.Mock }

// 3 players; round 1 (1 card) is finished, round 2 (2 cards, Ben deals) has Cy and Ann called, Ben (last) has not
type Entry = { calls: number | null, tricks: number | null }
let server: Entry[][]
const CARDS = [1, 2, 3, 2]
// the server's rule, written out on its own
const score = (e: Entry) => e.calls === null || e.tricks === null ? null : e.tricks * 2 + (e.calls === e.tricks ? 10 : 0)
const detail = () => ({
    id: 7, status: 'in_progress', startedAt: '', finishedAt: null, playerCount: 3,
    players: ['Ann', 'Ben', 'Cy'].map((name, i) => ({seat: i + 1, playerId: i + 10, name, nameInGame: name, totalScore: 0})),
    rounds: CARDS.map((cards, i) => ({
        roundNo: i + 1, cards, dealerSeat: i % 3 + 1,
        entries: server[i].map((e, p) => ({seat: p + 1, ...e, score: score(e)})),
    })),
})

interface Save { url: string, body: Record<string, number>, done: () => void, fail: () => void, lost: () => void }
let saves: Save[]
const settle = (i: number) => act(async () => { saves[i].done() })
const posted = () => mockApi.post.mock.calls.map(([url, body]) => `${(url as string).split('/').pop()} r${body.roundNo} ${Object.entries(body).filter(([k]) => k !== 'roundNo').map(([k, v]) => `${k}=${v}`)}`)

beforeAll(() => {
    window.matchMedia = window.matchMedia || ((query: string) => ({
        matches: false, media: query, onchange: null, addListener: jest.fn(), removeListener: jest.fn(),
        addEventListener: jest.fn(), removeEventListener: jest.fn(), dispatchEvent: jest.fn(),
    })) as unknown as typeof window.matchMedia
})
beforeEach(() => {
    jest.useFakeTimers()
    server = [
        [{calls: 0, tricks: 0}, {calls: 1, tricks: 1}, {calls: 1, tricks: 0}],
        [{calls: 0, tricks: null}, {calls: null, tricks: null}, {calls: 1, tricks: null}],
        [0, 1, 2].map(() => ({calls: null, tricks: null})), [0, 1, 2].map(() => ({calls: null, tricks: null})),
    ]
    saves = []
    mockApi.get.mockReset().mockImplementation(async () => ({data: detail()}))
    mockApi.post.mockReset().mockImplementation((url: string, body: Record<string, number>) => new Promise((resolve, reject) => {
        const entry = () => {
            const seat = Number(Object.keys(body).find((k) => k.startsWith('player'))!.slice(6))
            server[body.roundNo - 1][seat - 1][url.endsWith('/call') ? 'calls' : 'tricks'] = body[`player${seat}`]
        }
        saves.push({url, body, done: () => { entry(); resolve({}) }, fail: () => reject(new Error('Network Error')), lost: () => { entry(); reject(new Error('timeout')) }})
    }))
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks() })

const flush = (ms = 0) => act(async () => { jest.advanceTimersByTime(ms) })
const open = async (strict = false) => {
    const Wrap = strict ? React.StrictMode : React.Fragment
    const view = render(<Wrap><ChakraProvider><MemoryRouter initialEntries={['/game/7']}><Routes>
        <Route path='/game/:gameId' element={<GameScreen/>}/><Route path='/' element={<div>home page</div>}/>
        <Route path='/autoplay/:gameId' element={<div>autoplay page</div>}/>
    </Routes></MemoryRouter></ChakraProvider></Wrap>)
    await flush(0); await flush(200); await flush(5000) // the load's own loop
    await screen.findByRole('button', {name: /^Ben, round 2,/})
    return view
}
const cell = (name: RegExp) => screen.getByRole('button', {name})
const num = (label: string) => screen.getByRole('button', {name: label})
const pick = (who: RegExp, label: string) => { fireEvent.click(cell(who)); fireEvent.click(num(label)) }

const zeros = Array.from({length: 8}, (_, i) => ({roundno: i + 1, player1: 0, player2: 1, player3: 1}))
const earlier: GameRows = {
    gameId: 3, status: 'finished', playerIds: [10, 11, 12], names: ['Ann', 'Ben', 'Cy'], dealers: [],
    calls: zeros as never, tricks: zeros.map((r) => ({...r, player2: 0, player3: 0})) as never, scores: zeros as never,
}
const card = () => screen.queryByTestId('achievement')
const finishRound2 = () => {
    pick(/^Ben, round 2,/, 'Call 0')
    pick(/^Cy, round 2,/, 'Won 1')
    pick(/^Ann, round 2,/, 'Won 0')
    pick(/^Ben, round 2,/, 'Won 1')
}
beforeEach(() => { (loadCareerGames as jest.Mock).mockReset().mockResolvedValue([earlier]) })

test('the card comes when the last tricks of the round are in, not before, and leaves after about four seconds', async () => {
    await open()
    expect(card()).toBeNull()                                            // opening a game in progress earns nothing new
    pick(/^Ben, round 2,/, 'Call 0')
    pick(/^Cy, round 2,/, 'Won 1')
    pick(/^Ann, round 2,/, 'Won 0')
    await flush()
    expect(card()).toBeNull()                                            // Ben's tricks are still missing
    pick(/^Ben, round 2,/, 'Won 1')
    await flush()
    expect(card()).toHaveTextContent('Zen master')
    expect(card()).toHaveTextContent('Ann')
    expect(screen.getAllByRole('status').some((e) => /Ann earned Bronze Zen master/.test(e.textContent ?? ''))).toBe(true)
    await flush(3900); expect(card()).not.toBeNull()
    await flush(100 + 400); expect(card()).toBeNull()
})

test('it never blocks picking: the next cell opens and a pick is saved while the card shows, and the card stays away while the picker is open', async () => {
    await open()
    finishRound2()
    await flush()
    expect(card()).not.toBeNull()
    expect(getComputedStyle(card()!).pointerEvents).not.toBe('auto')
    fireEvent.click(cell(/^Ann, round 3,/))                              // the picker opens at once, under the card's time
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(card()).toBeNull()                                            // the card does not cover the number picker
    fireEvent.click(num('Call 0'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(cell(/^Ann, round 3, called 0/)).toBeTruthy()                 // the pick was made and shown
    expect(card()).not.toBeNull()                                        // and the card is back
})

test('a pick that fails to save is rolled back and takes its card with it', async () => {
    await open()
    finishRound2()
    await flush()
    expect(card()).not.toBeNull()
    await act(async () => { saves[0].fail() })                           // the first save is lost: all four picks go back
    await flush(10)
    expect(card()).toBeNull()
    expect(screen.getByRole('alert')).toBeTruthy()
    await flush(10000); expect(card()).toBeNull()
})

test('undoing a correction that had earned a medal removes the card quietly, and StrictMode shows one card only', async () => {
    await open(true)
    finishRound2()
    await flush()
    expect(screen.getAllByTestId('achievement')).toHaveLength(1)
    pick(/^Ann, round 2,/, 'Won 1')                                      // a correction: Ann did not make her 0 after all
    await flush()
    expect(card()).toBeNull()
})

test('a server that cannot list the games shows no card and leaves the table working', async () => {
    (loadCareerGames as jest.Mock).mockRejectedValue(new Error('down'))
    await open()
    finishRound2()
    await flush()
    expect(card()).toBeNull()
    expect(cell(/^Ben, round 2, called 0, won 1/)).toBeTruthy()
})
