import React from "react";
import {fireEvent, render, screen, waitFor, within} from "@testing-library/react";
import {ChakraProvider} from "@chakra-ui/react";
import {MemoryRouter, Route, Routes} from "react-router-dom";
import * as api from "../../Utils/gamesApi";
import {AnonymiseSheet, DeleteGameSheet, DeletePlayerSheets} from "./ConfirmSheets";
import {PlayersScreen} from "./PlayersScreen";

// the minimum-loop hold is tested in Loaders/Loading.test.tsx. Mocked here because the first Chakra render in jsdom takes longer than the 200 ms delay,
// so the real hold (3.4 s) would outlast the findBy timeouts of tests that only care about the loaded sheet.
jest.mock("../Loaders/Loading", () => ({...jest.requireActual("../Loaders/Loading"), useMinLoop: (loading: boolean) => loading}))
jest.mock("../../Utils/gamesApi", () => ({
    getPlayerSummaries: jest.fn(), getPlayerGames: jest.fn(), getDeleteImpact: jest.fn(), deletePlayer: jest.fn(), deleteGame: jest.fn(),
    anonymisePlayer: jest.fn(), abandonGame: jest.fn(), getGame: jest.fn(), saveRound: jest.fn(), clearRound: jest.fn(),
    messageOf: (e: any, fallback: string) => e?.response?.data?.msg ?? fallback,
}))
const m = api as jest.Mocked<typeof api>

const player = (over: Partial<api.PlayerSummary> = {}): api.PlayerSummary => ({
    id: 5, name: 'Ann', anonymised: false, gamesPlayed: 2, finishedGames: 1, wins: 1, averageScore: 120, best: null, worst: null, ...over,
})
const summary = (id: number, status: api.GameStatus, names: string[]): api.GameSummary => ({
    id, status, startedAt: '2026-12-20T10:00:00Z', finishedAt: null, playerCount: names.length, roundsPlayed: 3, totalRounds: 25,
    players: names.map((name, i) => ({seat: i + 1, playerId: i + 5, name, totalScore: 10 * i})),
})
const withRouter = (ui: React.ReactNode, path = '/', routes?: React.ReactNode) => render(
    <ChakraProvider><MemoryRouter initialEntries={[path]}>{routes ?? <Routes><Route path="*" element={ui}/></Routes>}</MemoryRouter></ChakraProvider>)

beforeEach(() => jest.resetAllMocks())

describe('delete player', () => {
    const open = (p = player()) => {
        const onDeleted = jest.fn(), onAnonymise = jest.fn(), onClose = jest.fn()
        withRouter(<DeletePlayerSheets player={p} onClose={onClose} onAnonymise={onAnonymise} onDeleted={onDeleted}/>)
        return {onDeleted, onAnonymise, onClose}
    }

    test('with games: anonymise is offered first, the second sheet needs a tick, then the number of games goes to the server', async () => {
        m.getDeleteImpact.mockResolvedValue({games: 2, inProgress: false})
        m.getPlayerGames.mockResolvedValue({total: 2, games: [summary(1, 'finished', ['Ann', 'Ben']), summary(2, 'abandoned', ['Ann', 'Cat'])]})
        m.deletePlayer.mockResolvedValue(undefined)
        const {onDeleted, onAnonymise} = open()
        await screen.findByText(/Deleting also removes/)
        const first = screen.getByRole('alertdialog', {name: 'Delete Ann?'})
        expect(within(first).getByText('2 games')).toBeTruthy()
        expect(within(first).getAllByRole('button').map(b => b.textContent)).toEqual(['Anonymise instead', 'Continue to delete', 'Cancel'])
        expect(m.deletePlayer).not.toHaveBeenCalled()
        fireEvent.click(within(first).getByText('Continue to delete'))
        const second = await screen.findByRole('alertdialog', {name: '2 games will be deleted'})
        expect(within(second).getByText(/Ben, Cat also lose these games/)).toBeTruthy()
        const del = within(second).getByRole('button', {name: 'Delete Ann and 2 games'}) as HTMLButtonElement
        expect(del.disabled).toBe(true)
        expect(within(second).getByText('Keep everything')).toBeTruthy()
        fireEvent.click(within(second).getByRole('checkbox'))
        expect(del.disabled).toBe(false)
        fireEvent.click(del)
        await waitFor(() => expect(onDeleted).toHaveBeenCalled())
        expect(m.deletePlayer).toHaveBeenCalledWith(5, 2)
        expect(onAnonymise).not.toHaveBeenCalled()
    })

    test('"Anonymise instead" hands over to the anonymise step', async () => {
        m.getDeleteImpact.mockResolvedValue({games: 1, inProgress: false})
        m.getPlayerGames.mockResolvedValue({total: 1, games: [summary(1, 'finished', ['Ann', 'Ben'])]})
        const {onAnonymise} = open()
        fireEvent.click(await screen.findByText('Anonymise instead'))
        expect(onAnonymise).toHaveBeenCalled()
    })

    test('a player with no games needs only the first sheet', async () => {
        m.getDeleteImpact.mockResolvedValue({games: 0, inProgress: false})
        m.getPlayerGames.mockResolvedValue({total: 0, games: []})
        m.deletePlayer.mockResolvedValue(undefined)
        const {onDeleted} = open(player({gamesPlayed: 0}))
        fireEvent.click(await screen.findByRole('button', {name: 'Delete player'}))
        await waitFor(() => expect(onDeleted).toHaveBeenCalled())
        expect(m.deletePlayer).toHaveBeenCalledWith(5, 0)
    })

    test('a player in the game being played is refused, with a way to that game', async () => {
        m.getDeleteImpact.mockResolvedValue({games: 3, inProgress: true})
        m.getPlayerGames.mockResolvedValue({total: 3, games: []})
        open()
        const sheet = await screen.findByRole('alertdialog', {name: 'Ann is playing now'})
        expect(within(sheet).getByRole('link', {name: 'Open that game'}).getAttribute('href')).toBe('/game')
        expect(within(sheet).queryByText(/Delete Ann/)).toBeNull()
        expect(m.deletePlayer).not.toHaveBeenCalled()
    })

    test('the server refusing shows its words and keeps the sheet', async () => {
        m.getDeleteImpact.mockResolvedValue({games: 0, inProgress: false})
        m.getPlayerGames.mockResolvedValue({total: 0, games: []})
        m.deletePlayer.mockRejectedValue({response: {data: {msg: 'That player is in the game being played.'}}})
        open()
        fireEvent.click(await screen.findByRole('button', {name: 'Delete player'}))
        expect((await screen.findByRole('alert')).textContent).toBe('That player is in the game being played.')
    })
})

describe('delete game', () => {
    const game = (status: api.GameStatus) => ({id: 9, status, startedAt: '2026-12-20T10:00:00Z', roundsPlayed: 4, players: [{name: 'Ann'}, {name: 'Ben'}]})

    test('names the players and rounds, keeps the game by default, deletes only on the red button', async () => {
        m.deleteGame.mockResolvedValue(undefined)
        const onDeleted = jest.fn()
        withRouter(<DeleteGameSheet game={game('finished')} onClose={jest.fn()} onDeleted={onDeleted} onAbandoned={jest.fn()}/>)
        const sheet = await screen.findByRole('alertdialog')
        expect(within(sheet).getByText(/Ann, Ben/)).toBeTruthy()
        expect(within(sheet).getByText(/4 rounds played, finished/)).toBeTruthy()
        expect(within(sheet).getAllByRole('button').map(b => b.textContent)).toEqual(['Keep the game', 'Delete game'])
        expect(m.deleteGame).not.toHaveBeenCalled()
        fireEvent.click(within(sheet).getByText('Delete game'))
        await waitFor(() => expect(onDeleted).toHaveBeenCalled())
        expect(m.deleteGame).toHaveBeenCalledWith(9)
    })

    test('a game being played cannot be deleted from the sheet', async () => {
        m.abandonGame.mockResolvedValue({} as api.GameDetail)
        const onAbandoned = jest.fn(), onDeleted = jest.fn()
        withRouter(<DeleteGameSheet game={game('in_progress')} onClose={jest.fn()} onDeleted={onDeleted} onAbandoned={onAbandoned}/>)
        const sheet = await screen.findByRole('alertdialog', {name: 'This game is being played'})
        expect(within(sheet).queryByText('Delete game')).toBeNull()
        expect(m.deleteGame).not.toHaveBeenCalled()
        fireEvent.click(within(sheet).getByRole('button', {name: 'Abandon game'}))
        await waitFor(() => expect(onAbandoned).toHaveBeenCalled())
        expect(m.abandonGame).toHaveBeenCalledWith(9)
        expect(onDeleted).not.toHaveBeenCalled()
    })
})

test('anonymise says the new label and that nothing is lost, and calls the server only on the red button', async () => {
    m.anonymisePlayer.mockResolvedValue({id: 5, name: 'Former player 5', gamesKept: 2})
    const onDone = jest.fn()
    withRouter(<AnonymiseSheet player={player()} onClose={jest.fn()} onDone={onDone}/>)
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText('Former player 5')).toBeTruthy()
    expect(within(sheet).getByText(/All 2 games and every score stay/)).toBeTruthy()
    expect(m.anonymisePlayer).not.toHaveBeenCalled()
    fireEvent.click(within(sheet).getByText('Anonymise'))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(m.anonymisePlayer).toHaveBeenCalledWith(5)
})

describe('players list', () => {
    test('rows say games and wins, an anonymised player is marked, the search narrows the list', async () => {
        m.getPlayerSummaries.mockResolvedValue([player(), player({id: 6, name: 'Former player 6', anonymised: true, gamesPlayed: 1, wins: 0}), player({id: 7, name: 'Bob', gamesPlayed: 0, wins: 0})])
        withRouter(<PlayersScreen/>)
        expect(await screen.findByText('2 games · 1 win')).toBeTruthy()
        expect(screen.getByText('1 game · 0 wins')).toBeTruthy()
        expect(screen.getByText('F').className).toContain('anon') // the grey avatar
        expect(screen.getByRole('link', {name: /Ann/}).getAttribute('href')).toBe('/players/5')
        fireEvent.change(screen.getByLabelText('Find a player'), {target: {value: 'bo'}})
        expect(screen.queryByText('Ann')).toBeNull()
        expect(screen.getByText('Bob')).toBeTruthy()
        fireEvent.change(screen.getByLabelText('Find a player'), {target: {value: 'zzz'}})
        expect(screen.getByText('No player matches.')).toBeTruthy()
    })

    test('the server being away shows a retry', async () => {
        m.getPlayerSummaries.mockRejectedValueOnce(new Error('down')).mockResolvedValue([player()])
        withRouter(<PlayersScreen/>)
        fireEvent.click(await screen.findByRole('button', {name: 'Try again'}))
        expect(await screen.findByText('Ann')).toBeTruthy()
    })
})
