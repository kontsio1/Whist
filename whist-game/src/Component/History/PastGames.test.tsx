import {fireEvent, render, screen, waitFor} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {PastGames} from "./PastGames";
import {getGames, GameSummary} from "../../Utils/gamesApi";

jest.mock("../../Utils/gamesApi")
const mockGet = getGames as jest.Mock

const summary = (id: number, over: Partial<GameSummary> = {}): GameSummary => ({
    id, status: 'finished', startedAt: new Date(2020, 0, 5, 18, 30).toISOString(), finishedAt: null, playerCount: 2,
    roundsPlayed: 51, totalRounds: 51,
    players: [{seat: 1, playerId: 1, name: 'Ann', totalScore: 40}, {seat: 2, playerId: 2, name: 'Ben', totalScore: 52}], ...over,
})
const renderList = () => render(<MemoryRouter><PastGames/></MemoryRouter>)
beforeEach(() => mockGet.mockReset())

test('lists the games newest first with date, status, result and players, each opening its detail', async () => {
    mockGet.mockResolvedValue({total: 2, games: [
        summary(9, {status: 'in_progress', roundsPlayed: 6, totalRounds: 51}),
        summary(8),
    ]})
    renderList()
    const links = await screen.findAllByRole('link', {name: /Ann, Ben/})
    expect(links.map(l => l.getAttribute('href'))).toEqual(['/history/9', '/history/8'])
    expect(links[0].textContent).toContain('round 7 of 51')
    expect(links[0].textContent).toContain('In progress')
    expect(links[0].textContent).toContain('Ben leads')
    expect(links[1].textContent).toContain('51 rounds')
    expect(links[1].textContent).toContain('Ben wins')
    expect(links[1].textContent).toContain('5 Jan 2020')
    expect(screen.getByText('2 of 2 shown')).toBeTruthy()
    expect(screen.queryByRole('button', {name: /Show/})).toBeNull()
    expect(mockGet).toHaveBeenCalledWith(10, 0) // a page, never the whole history
})

test('a game nobody has scored in says so instead of naming a leader', async () => {
    mockGet.mockResolvedValue({total: 1, games: [summary(3, {status: 'abandoned', roundsPlayed: 0, players: [
        {seat: 1, playerId: 1, name: 'Ann', totalScore: 0}, {seat: 2, playerId: 2, name: 'Ben', totalScore: 0}]})]})
    renderList()
    expect(await screen.findByText('No rounds played')).toBeTruthy()
    expect(screen.getByText('Abandoned')).toBeTruthy()
})

test('Show more asks for the next page from where the list ends and says how many are shown', async () => {
    const page1 = Array.from({length: 10}, (_, i) => summary(25 - i))
    const page2 = Array.from({length: 5}, (_, i) => summary(15 - i))
    mockGet.mockResolvedValueOnce({total: 15, games: page1}).mockResolvedValueOnce({total: 15, games: page2})
    renderList()
    expect(await screen.findByText('10 of 15 shown')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', {name: 'Show 5 more'}))
    expect(await screen.findByText('15 of 15 shown')).toBeTruthy()
    expect(mockGet).toHaveBeenLastCalledWith(10, 10)
    expect(screen.getAllByRole('link', {name: /Ann, Ben/})).toHaveLength(15)
    expect(screen.queryByRole('button', {name: /Show/})).toBeNull()
})

test('a game made while paging does not appear twice', async () => {
    const page1 = Array.from({length: 10}, (_, i) => summary(25 - i))
    mockGet.mockResolvedValueOnce({total: 16, games: page1})
        .mockResolvedValueOnce({total: 16, games: [summary(16), ...Array.from({length: 5}, (_, i) => summary(15 - i))]})
    renderList()
    fireEvent.click(await screen.findByRole('button', {name: 'Show 6 more'}))
    await screen.findByText('15 of 16 shown')
    expect(screen.getAllByRole('link', {name: /Ann, Ben/})).toHaveLength(15)
})

test('a failed "show more" keeps the games and offers another try', async () => {
    mockGet.mockResolvedValueOnce({total: 15, games: Array.from({length: 10}, (_, i) => summary(25 - i))}).mockRejectedValueOnce(new Error('down'))
    renderList()
    fireEvent.click(await screen.findByRole('button', {name: 'Show 5 more'}))
    expect((await screen.findByRole('alert')).textContent).toContain('Could not load more')
    expect(screen.getAllByRole('link', {name: /Ann, Ben/})).toHaveLength(10)
    expect(screen.getByRole('button', {name: 'Show 5 more'})).toBeTruthy()
})

test('no games shows the empty state with a way to start one', async () => {
    mockGet.mockResolvedValue({total: 0, games: []})
    renderList()
    expect(await screen.findByText('No games yet')).toBeTruthy()
    expect(screen.getByRole('link', {name: 'Start a game'}).getAttribute('href')).toBe('/setup')
})

test('when the server cannot be reached it says nothing is lost and Try again loads the list', async () => {
    mockGet.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce({total: 1, games: [summary(1)]})
    renderList()
    expect(await screen.findByText('Can’t load your games')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', {name: 'Try again'}))
    await waitFor(() => expect(screen.getAllByRole('link', {name: /Ann, Ben/})).toHaveLength(1))
})

test('the menu icon (not a back arrow) is at the top left and goes to the main menu; there is no settings button', async () => {
    mockGet.mockResolvedValue({total: 0, games: []})
    renderList()
    await screen.findByText(/No games/i)
    expect(screen.getByRole('link', {name: 'Menu'}).getAttribute('href')).toBe('/')
    expect(screen.queryByRole('link', {name: /Back/})).toBeNull()
    expect(screen.queryByRole('button', {name: 'Settings'})).toBeNull()
})
