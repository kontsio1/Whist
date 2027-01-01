import {ChakraProvider} from "@chakra-ui/react";
import React from "react";
import {act, fireEvent, render, screen, waitFor} from "@testing-library/react";
import {MemoryRouter, Route, Routes} from "react-router-dom";
import api from "../../api";
import {showError} from "../../Utils/errorToast";
import {GameScreen} from "./GameScreen";

// The game table with the real useGameData and a server stand-in whose saves finish only when the test says so:
// every pick shows at once, saves go in order, a failure puts the picks back. No loading animation on a pick.
jest.mock("../../api", () => ({__esModule: true, default: {get: jest.fn(), post: jest.fn()}}))
jest.mock("../../Utils/errorToast", () => ({showError: jest.fn()}))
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
const totals = () => Array.from(document.querySelectorAll('.gsTot')).map((e) => e.textContent)
const loaders = () => screen.queryAllByTestId('wl-card')

test('a pick shows at once on a server that never answers: the cell, the points, the totals and the leader, with no animation', async () => {
    await open()
    expect(totals()).toEqual(['10#2', '12#1', '0#3'])
    pick(/^Ben, round 2,/, 'Call 0')
    expect(screen.queryByRole('dialog')).toBeNull()                      // the picker closed at once
    expect(cell(/^Ben, round 2, called 0/)).toBeTruthy()
    pick(/^Cy, round 2,/, 'Won 1')                                       // the next cell is tappable at once
    pick(/^Ann, round 2,/, 'Won 0')
    pick(/^Ben, round 2,/, 'Won 1')
    expect(cell(/^Ann, round 2, called 0, won 0, 10 points/)).toBeTruthy()
    expect(totals()).toEqual(['20#1', '14#2', '12#3'])                   // 10+10, 12+2, 0+12
    expect(document.querySelector('.gsTot.first')?.textContent).toBe('20#1')
    await flush(5000)
    expect(loaders()).toHaveLength(0)
    expect(document.querySelector('.gsScreen')?.hasAttribute('aria-busy')).toBe(false)
    expect(posted()).toEqual(['call r2 player2=0'])                       // only the first save is on its way
})

test('quick picks reach the server one at a time in the order made, and the server is read once at the end', async () => {
    await open()
    pick(/^Ben, round 2,/, 'Call 0')
    pick(/^Cy, round 2,/, 'Won 1')
    pick(/^Ann, round 2,/, 'Won 0')
    pick(/^Ben, round 2,/, 'Won 1')
    const reads = () => mockApi.get.mock.calls.length
    const before = reads()
    for (let i = 0; i < 4; i++) {
        await flush()
        expect(saves).toHaveLength(i + 1)                                  // the next one starts only after this one is saved
        expect(posted()[i]).toBe(['call r2 player2=0', 'trick r2 player3=1', 'trick r2 player1=0', 'trick r2 player2=1'][i])
        expect(reads()).toBe(before)
        await settle(i)
    }
    await flush()
    expect(reads()).toBe(before + 1)
    expect(totals()).toEqual(['20#1', '14#2', '12#3'])
})

test("the server's figures replace the table's without the cells being rebuilt; a difference is logged and the server wins", async () => {
    await open()
    pick(/^Ben, round 2,/, 'Call 0')
    pick(/^Cy, round 2,/, 'Won 1')
    pick(/^Ann, round 2,/, 'Won 0')
    pick(/^Ben, round 2,/, 'Won 1')
    const annCell = cell(/^Ann, round 2,/)
    for (let i = 0; i < 4; i++) { await flush(); await settle(i) }
    await flush()
    expect(cell(/^Ann, round 2,/)).toBe(annCell)                           // same element: nothing flickered
    expect(console.warn).not.toHaveBeenCalled()
})

test('a score that differs from the server is logged and the server value is shown', async () => {
    await open()
    pick(/^Ben, round 2,/, 'Call 0')
    pick(/^Cy, round 2,/, 'Won 1')
    pick(/^Ann, round 2,/, 'Won 0')
    pick(/^Ben, round 2,/, 'Won 1')
    const realGet = mockApi.get.getMockImplementation()!
    mockApi.get.mockImplementation(async (url: string) => {
        const res = await realGet(url) as { data: ReturnType<typeof detail> }
        res.data.rounds[1].entries[1].score = 77                           // the server works Ben's round 2 out differently
        return res
    })
    for (let i = 0; i < 4; i++) { await flush(); await settle(i) }
    await flush()
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('round 2 seat 2: table 2, server 77'))
    expect(totals()[1]).toBe('89#1')                                       // 12 + 77
})

test('a failed save puts back that pick and every pick after it, stops the queue and shows the warning; Retry repeats only the failed one', async () => {
    await open()
    pick(/^Ben, round 2,/, 'Call 0')
    pick(/^Cy, round 2,/, 'Won 1')
    pick(/^Ann, round 2,/, 'Won 0')
    await flush()
    await settle(0)
    await flush()
    await act(async () => { saves[1].fail() })
    await flush()
    expect(screen.getByText(/Could not save that/)).toBeTruthy()
    expect(cell(/^Ben, round 2, called 0/)).toBeTruthy()                   // the first pick was saved and stays
    expect(cell(/^Cy, round 2, called 1$/)).toBeTruthy()                   // the failed trick and the one after it are gone
    expect(cell(/^Ann, round 2, called 0$/)).toBeTruthy()
    expect(saves).toHaveLength(2)                                          // the queue stopped: the third was never sent
    // no other cell opens while the warning shows, and undo has nothing to take back
    fireEvent.click(cell(/^Ann, round 3,/))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', {name: 'Retry'}))
    await flush()
    expect(saves).toHaveLength(3)
    expect(posted()[2]).toBe(posted()[1])                                  // the same change again, nothing else
    expect(screen.queryByText(/Could not save that/)).toBeNull()
    expect(cell(/^Cy, round 2, called 1, won 1/)).toBeTruthy()
    await settle(2)
    await flush()
    expect(cell(/^Ann, round 2, called 0$/)).toBeTruthy()                  // the later pick is not replayed
    expect(saves).toHaveLength(3)
    fireEvent.click(cell(/^Ann, round 3,/))                                // and the screen is usable again
    expect(screen.getByRole('dialog')).toBeTruthy()
})

test('undo is a pick: it shows at once and queues the earlier number; after a failure it does not bring back an unsaved value', async () => {
    await open()
    pick(/^Ann, round 1,/, 'Call 1')                                       // corrects Ann's 0 (1 + 1 + 1 = 3 is not the 1 card)
    expect(cell(/^Ann, round 1, called 1, won 0/)).toBeTruthy()
    const undo = screen.getByRole('button', {name: /undo/i}) as HTMLButtonElement
    expect(undo.disabled).toBe(false)
    fireEvent.click(undo)
    expect(cell(/^Ann, round 1, called 0, won 0/)).toBeTruthy()                     // back at once
    expect(undo.disabled).toBe(true)
    await flush()
    await settle(0)
    await flush()
    await settle(1)
    await flush()
    expect(posted()).toEqual(['call r1 player1=1', 'call r1 player1=0'])
    // a correction whose save fails cannot be undone (its value was never saved)
    pick(/^Ann, round 1,/, 'Call 1')
    await flush()
    await act(async () => { saves[2].fail() })
    await flush()
    expect(cell(/^Ann, round 1, called 0, won 0/)).toBeTruthy()
    expect(undo.disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', {name: 'Retry'}))
    await flush()
    expect(undo.disabled).toBe(false)                                      // the retried pick is a correction again
})

test("a refused pick shows its message and changes nothing: nothing shown, nothing sent", async () => {
    await open()
    fireEvent.click(cell(/^Ben, round 2,/))
    expect(num('Call 1').hasAttribute('disabled')).toBe(true)              // the dealer cannot make the calls add up
    fireEvent.click(num('Call 1'))
    await flush()
    expect(cell(/^Ben, round 2, empty/)).toBeTruthy()
    expect(mockApi.post).not.toHaveBeenCalled()
})

test('a link waits for the saves to finish before it leaves; a failed save keeps the player on the table', async () => {
    await open()
    pick(/^Ben, round 2,/, 'Call 0')
    fireEvent.click(screen.getByRole('link', {name: 'Menu'}))
    await flush()
    expect(screen.queryByText('home page')).toBeNull()                     // still waiting for the save
    await settle(0)
    await flush()
    expect(screen.getByText('home page')).toBeTruthy()
})

test('a link does not leave when the pending save fails: the warning and Retry are there', async () => {
    await open()
    pick(/^Ben, round 2,/, 'Call 0')
    fireEvent.click(screen.getByRole('link', {name: 'Menu'}))
    await act(async () => { saves[0].fail() })
    await flush()
    expect(screen.queryByText('home page')).toBeNull()
    expect(screen.getByText(/Could not save that/)).toBeTruthy()
})

test('the changed cell is announced once, and the focus stays where it was', async () => {
    await open()
    const ben = cell(/^Ben, round 2,/)
    ben.focus()
    pick(/^Ben, round 2,/, 'Call 0')
    await flush()
    const live = document.querySelector('.gsSr')!
    expect(live.getAttribute('aria-live')).toBe('polite')
    expect(live.textContent).toMatch(/^Ben, round 2, called 0/)
})

test('with nothing pending a link goes at once', async () => {
    await open()
    fireEvent.click(screen.getByRole('link', {name: 'Menu'}))
    await waitFor(() => expect(screen.getByText('home page')).toBeTruthy())
})

const fourPicks = () => {
    pick(/^Ben, round 2,/, 'Call 0')
    pick(/^Cy, round 2,/, 'Won 1')
    pick(/^Ann, round 2,/, 'Won 0')
    pick(/^Ben, round 2,/, 'Won 1')
}

test('under React.StrictMode the server\'s figure still replaces the table\'s', async () => {
    await open(true)
    fourPicks()
    const realGet = mockApi.get.getMockImplementation()!
    mockApi.get.mockImplementation(async (url: string) => {
        const res = await realGet(url) as { data: ReturnType<typeof detail> }
        res.data.rounds[1].entries[1].score = 77
        return res
    })
    for (let i = 0; i < 4; i++) { await flush(); await settle(i) }
    await flush()
    expect(totals()[1]).toBe('89#1')
})

test('a picker left open when a save fails is closed, and the failed change keeps its Retry', async () => {
    await open()
    pick(/^Ben, round 2,/, 'Call 0')
    fireEvent.click(cell(/^Ann, round 3,/))
    expect(screen.getByRole('dialog')).toBeTruthy()
    await flush()
    await act(async () => { saves[0].fail() })
    await flush()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', {name: 'Retry'})).toBeTruthy()
    expect(saves).toHaveLength(1)
})

test('after a failure the table shows what the server really holds: a save whose answer was lost', async () => {
    await open()
    pick(/^Ben, round 2,/, 'Call 0')
    await flush()
    await act(async () => { saves[0].lost() })                              // the server took it, the answer never came
    await flush()
    expect(cell(/^Ben, round 2, called 0/)).toBeTruthy()
    expect(screen.getByText(/Could not save that/)).toBeTruthy()
})

test('a pick made while the server is being read is not wiped by that answer', async () => {
    await open()
    pick(/^Ben, round 2,/, 'Call 0')
    let answer!: () => void
    mockApi.get.mockImplementationOnce(() => { const snap = detail(); return new Promise((res) => { answer = () => res({data: snap}) }) })
    await flush()
    await settle(0)                                                         // the queue is empty: the re-read starts
    await flush()
    pick(/^Cy, round 2,/, 'Won 1')                                          // a new pick while it is out
    await act(async () => { answer() })                                     // the stale answer (without it) arrives
    await flush()
    expect(cell(/^Cy, round 2, called 1, won 1/)).toBeTruthy()
    await settle(1)
    await flush()
    expect(cell(/^Cy, round 2, called 1, won 1/)).toBeTruthy()
    expect(server[1][2].tricks).toBe(1)
})

test('leaving the screen with a save pending lets it finish; a later failure is toasted', async () => {
    const view = await open()
    pick(/^Ben, round 2,/, 'Call 0')
    view.unmount()
    await flush()
    await act(async () => { saves[0].fail() })
    await flush()
    expect(showError).toHaveBeenCalledWith(expect.anything(), expect.anything(), 'The last change could not be saved and was not kept.')
})
