import {ChakraProvider} from "@chakra-ui/react";
import {fireEvent, render, screen, waitFor, within} from "@testing-library/react";
import {MemoryRouter, Route, Routes, useLocation} from "react-router-dom";
import {PastGameDetail} from "./PastGameDetail";
import {abandonGame, createGame, deleteGame, GameDetail, getGame, getGames, getPlayers, resumeGame, setSeatPlayer} from "../../Utils/gamesApi";

// the minimum-loop hold is tested in Loaders/Loading.test.tsx. Mocked here because the first Chakra render in jsdom takes longer than the 200 ms delay,
// so the real hold (3.4 s) would outlast the findBy timeouts of tests that only care about the loaded sheet.
jest.mock("../Loaders/Loading", () => ({...jest.requireActual("../Loaders/Loading"), useMinLoop: (loading: boolean) => loading}))
jest.mock("../../Utils/gamesApi")
const mockGame = getGame as jest.Mock, mockGames = getGames as jest.Mock
const mockResume = resumeGame as jest.Mock, mockCreate = createGame as jest.Mock

const entry = (seat: number, calls: number, tricks: number) => ({seat, calls, tricks, score: tricks * 2 + (calls === tricks ? 10 : 0)})
const blank = (seat: number) => ({seat, calls: null, tricks: null, score: null})
const detail = (status: GameDetail['status'], over: Partial<GameDetail> = {}): GameDetail => ({
    id: 4, status, startedAt: new Date(2020, 0, 5, 18, 30).toISOString(), finishedAt: null, playerCount: 3,
    players: [
        {seat: 1, playerId: 11, name: 'Ann', nameInGame: 'Ann', totalScore: 12},
        {seat: 2, playerId: 12, name: 'Ben', nameInGame: 'Ben', totalScore: 10},
        {seat: 3, playerId: 13, name: 'Cat', nameInGame: 'Cat', totalScore: 10},
    ],
    rounds: [
        {roundNo: 1, cards: 1, dealerSeat: 2, entries: [entry(1, 1, 1), entry(2, 0, 0), entry(3, 0, 0)]},
        {roundNo: 2, cards: 2, dealerSeat: 3, entries: [blank(1), blank(2), blank(3)]},
    ], ...over,
})
const Where = () => <div data-testid={'at'}>{useLocation().pathname}</div>
const renderAt = (id = 4) => render(<ChakraProvider><MemoryRouter initialEntries={[`/history/${id}`]}>
    <Routes><Route path="/history/:gameId" element={<PastGameDetail/>}/><Route path="*" element={<Where/>}/></Routes>
</MemoryRouter></ChakraProvider>)
beforeEach(() => { [mockGame, mockGames, mockResume, mockCreate].forEach(m => m.mockReset()) })

test('a finished game opens on its scoresheet with the winner named and highlighted, and offers Rematch (not Resume)', async () => {
    mockGame.mockResolvedValue(detail('finished'))
    renderAt()
    expect(await screen.findByText('Finished · Ann wins · 12')).toBeTruthy()
    const totals = Array.from(document.querySelectorAll('.tot div')).map(d => [d.textContent, d.className])
    expect(totals).toEqual([['12#1', 'w'], ['10#2', ''], ['10#2', '']])
    expect(screen.getByRole('button', {name: 'Rematch'})).toBeTruthy()
    expect(screen.queryByRole('button', {name: 'Resume'})).toBeNull()
    expect(screen.queryByText(/winner/i)).toBeNull() // no celebration screen
})

test('the scoresheet shows each cell, marks the dealer and leaves unplayed rounds blank', async () => {
    mockGame.mockResolvedValue(detail('abandoned'))
    renderAt()
    const cell = await screen.findByLabelText('round 1, Ann: called 1, won 1')
    expect(cell.textContent).toBe('121/1')
    expect(cell.className).toContain('hit')
    expect(screen.getByLabelText('round 1, Ben: called 0, won 0').className).toContain(' d') // Ben dealt round 1
    expect(document.querySelectorAll('.grid .gr')).toHaveLength(2)
    expect(document.querySelectorAll('.grid .gr')[1].querySelectorAll('.c:not(:empty)')).toHaveLength(0)
})

test('Edit and Delete game sit in the reserved place, below Resume', async () => {
    mockGame.mockResolvedValue(detail('abandoned'))
    renderAt()
    await screen.findByRole('button', {name: 'Resume'})
    const slot = document.querySelector('[data-slot="game-management"]')
    expect(slot).toBeTruthy()
    expect(Array.from(slot!.children).map(c => c.textContent)).toEqual(['Edit', 'Delete game'])
})

test('resuming an abandoned game with no other game in progress goes straight to the game screen', async () => {
    mockGame.mockResolvedValue(detail('abandoned'))
    mockGames.mockResolvedValue({total: 0, games: []})
    mockResume.mockResolvedValue(detail('in_progress'))
    renderAt()
    fireEvent.click(await screen.findByRole('button', {name: 'Resume'}))
    await waitFor(() => expect(screen.getByTestId('at').textContent).toBe('/game/4'))
    expect(mockResume).toHaveBeenCalledWith(4)
})

test('resuming while another game is in progress asks first and says it is kept as abandoned', async () => {
    mockGame.mockResolvedValue(detail('abandoned'))
    mockGames.mockResolvedValue({total: 2, games: [{id: 9, status: 'in_progress'}]})
    mockResume.mockResolvedValue(detail('in_progress'))
    renderAt()
    fireEvent.click(await screen.findByRole('button', {name: 'Resume'}))
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText(/continues at round 2 of 2/)).toBeTruthy()
    expect(within(sheet).getByText(/kept as abandoned. Nothing is erased/)).toBeTruthy()
    expect(mockResume).not.toHaveBeenCalled()
    fireEvent.click(within(sheet).getByRole('button', {name: 'Resume this game'}))
    await waitFor(() => expect(screen.getByTestId('at').textContent).toBe('/game/4'))
    expect(mockResume).toHaveBeenCalledWith(4)
})

test('the game in progress is looked up by status, not taken to be the newest game (resuming an old game makes it the live one)', async () => {
    mockGame.mockResolvedValue(detail('abandoned'))
    mockGames.mockResolvedValue({total: 1, games: [{id: 2, status: 'in_progress'}]}) // older than game 4
    renderAt()
    fireEvent.click(await screen.findByRole('button', {name: 'Resume'}))
    expect(await screen.findByRole('alertdialog')).toBeTruthy()
    expect(mockGames).toHaveBeenCalledWith(1, 0, 'in_progress')
})

test('cancelling the sheet changes nothing', async () => {
    mockGame.mockResolvedValue(detail('abandoned'))
    mockGames.mockResolvedValue({total: 2, games: [{id: 9, status: 'in_progress'}]})
    renderAt()
    fireEvent.click(await screen.findByRole('button', {name: 'Resume'}))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', {name: 'Cancel'}))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(mockResume).not.toHaveBeenCalled()
})

test('tapping Rematch twice starts one game, not two', async () => {
    mockGame.mockResolvedValue(detail('finished'))
    mockGames.mockResolvedValue({total: 0, games: []})
    mockCreate.mockResolvedValue({id: 20})
    renderAt()
    const button = await screen.findByRole('button', {name: 'Rematch'})
    fireEvent.click(button); fireEvent.click(button)
    await waitFor(() => expect(screen.getByTestId('at').textContent).toBe('/game/20'))
    expect(mockCreate).toHaveBeenCalledTimes(1)
})

test('Rematch starts a new game with the same players, the first deal one seat on, and opens it', async () => {
    mockGame.mockResolvedValue(detail('finished'))
    mockGames.mockResolvedValue({total: 0, games: []})
    mockCreate.mockResolvedValue({id: 20})
    renderAt()
    fireEvent.click(await screen.findByRole('button', {name: 'Rematch'}))
    await waitFor(() => expect(screen.getByTestId('at').textContent).toBe('/game/20'))
    expect(mockCreate).toHaveBeenCalledWith([11, 12, 13], 3) // round 1 was dealt by seat 2
})

test('a failed resume says so and stays on the game', async () => {
    mockGame.mockResolvedValue(detail('abandoned'))
    mockGames.mockResolvedValue({total: 1, games: []})
    mockResume.mockRejectedValue(new Error('409'))
    renderAt()
    fireEvent.click(await screen.findByRole('button', {name: 'Resume'}))
    expect((await screen.findByRole('alert')).textContent).toContain('Could not resume')
    expect(screen.getByRole('button', {name: 'Resume'})).toBeTruthy()
})

test('an unknown game says it was not found; an unreachable server offers Try again', async () => {
    mockGame.mockRejectedValueOnce({response: {status: 404}})
    const {unmount} = renderAt(99)
    expect(await screen.findByText('That game was not found')).toBeTruthy()
    expect(screen.queryByRole('button', {name: 'Try again'})).toBeNull()
    unmount()
    mockGame.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(detail('finished'))
    renderAt()
    fireEvent.click(await screen.findByRole('button', {name: 'Try again'}))
    expect(await screen.findByRole('button', {name: 'Rematch'})).toBeTruthy()
})

describe('Edit, Delete game and Abandon game (task c)', () => {
    test('Edit turns rounds and names into buttons: a round opens the edit screen, a name asks who sat there', async () => {
        mockGame.mockResolvedValue(detail('finished'))
        ;(getPlayers as jest.Mock).mockResolvedValue([{id: 11, name: 'Ann'}, {id: 12, name: 'Ben'}, {id: 13, name: 'Cat'}, {id: 14, name: 'Dan'}])
        ;(setSeatPlayer as jest.Mock).mockResolvedValue(detail('finished', {players: [
            {seat: 1, playerId: 11, name: 'Ann', nameInGame: 'Ann', totalScore: 12}, {seat: 2, playerId: 12, name: 'Ben', nameInGame: 'Ben', totalScore: 10},
            {seat: 3, playerId: 14, name: 'Dan', nameInGame: 'Dan', totalScore: 10}]}))
        renderAt()
        await screen.findByRole('button', {name: 'Rematch'})
        expect(screen.getByRole('link', {name: "Ann's page"}).getAttribute('href')).toBe('/players/11') // not editing: names open player pages
        fireEvent.click(screen.getByRole('button', {name: 'Edit'}))
        expect(screen.getByText('Tap a round to correct it, or a name to change who sat there.')).toBeTruthy()
        expect(screen.queryByRole('button', {name: 'Rematch'})).toBeNull()
        fireEvent.click(screen.getByRole('button', {name: 'Who sat here? Cat'}))
        const sheet = await screen.findByRole('dialog', {name: 'Who sat here?'})
        expect(within(sheet).queryByText('Ann')).toBeNull() // already in the game
        fireEvent.click(await within(sheet).findByRole('button', {name: 'Dan'}))
        await waitFor(() => expect(setSeatPlayer).toHaveBeenCalledWith(4, 3, 14))
        expect(await screen.findByLabelText('Who sat here? Dan')).toBeTruthy()
        fireEvent.click(screen.getByRole('button', {name: 'Edit round 1, Ben: called 0, won 0'}))
        await waitFor(() => expect(screen.getByTestId('at').textContent).toBe('/history/4/rounds/1/edit'))
    })

    test('Delete game asks first, then goes back to the list', async () => {
        mockGame.mockResolvedValue(detail('abandoned'))
        ;(deleteGame as jest.Mock).mockResolvedValue(undefined)
        renderAt()
        fireEvent.click(await screen.findByRole('button', {name: 'Delete game'}))
        const sheet = await screen.findByRole('alertdialog', {name: 'Delete this game?'})
        expect(deleteGame).not.toHaveBeenCalled()
        fireEvent.click(within(sheet).getByRole('button', {name: 'Delete game'}))
        await waitFor(() => expect(screen.getByTestId('at').textContent).toBe('/history'))
        expect(deleteGame).toHaveBeenCalledWith(4)
    })

    test('a game in progress is refused, with Abandon game first; after abandoning it can be deleted', async () => {
        mockGame.mockResolvedValueOnce(detail('in_progress')).mockResolvedValue(detail('abandoned'))
        ;(abandonGame as jest.Mock).mockResolvedValue(detail('abandoned'))
        renderAt()
        fireEvent.click(await screen.findByRole('button', {name: 'Delete game'}))
        const sheet = await screen.findByRole('alertdialog', {name: 'This game is being played'})
        expect(deleteGame).not.toHaveBeenCalled()
        fireEvent.click(within(sheet).getByRole('button', {name: 'Abandon game'}))
        await waitFor(() => expect(abandonGame).toHaveBeenCalledWith(4))
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
        expect(await screen.findByText(/^Abandoned/)).toBeTruthy() // the page reloaded the game
        fireEvent.click(screen.getByRole('button', {name: 'Delete game'}))
        expect(await screen.findByRole('alertdialog', {name: 'Delete this game?'})).toBeTruthy()
    })
})
