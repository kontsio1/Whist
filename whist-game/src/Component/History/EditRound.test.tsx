import React from "react";
import {fireEvent, render, screen, waitFor, within} from "@testing-library/react";
import {ChakraProvider} from "@chakra-ui/react";
import {MemoryRouter, Route, Routes, useLocation} from "react-router-dom";
import * as api from "../../Utils/gamesApi";
import {EditRound} from "./EditRound";

jest.mock("../../Utils/gamesApi", () => ({
    getPlayerSummaries: jest.fn(), getPlayerGames: jest.fn(), getDeleteImpact: jest.fn(), deletePlayer: jest.fn(), deleteGame: jest.fn(),
    anonymisePlayer: jest.fn(), getGame: jest.fn(), saveRound: jest.fn(), clearRound: jest.fn(),
    messageOf: (e: any, fallback: string) => e?.response?.data?.msg ?? fallback,
}))
const m = api as jest.Mocked<typeof api>

const withRouter = (ui: React.ReactNode, path = '/', routes?: React.ReactNode) => render(
    <ChakraProvider><MemoryRouter initialEntries={[path]}>{routes ?? <Routes><Route path="*" element={ui}/></Routes>}</MemoryRouter></ChakraProvider>)
const Where = () => <div data-testid={'at'}>{useLocation().pathname}</div>

beforeEach(() => jest.resetAllMocks())

describe('edit a round', () => {
    const entry = (seat: number, calls: number | null, tricks: number | null) =>
        ({seat, calls, tricks, score: calls === null || tricks === null ? null : tricks * 2 + (calls === tricks ? 10 : 0)})
    const game = (): api.GameDetail => ({
        id: 3, status: 'finished', startedAt: '2026-12-20T10:00:00Z', finishedAt: '2026-12-20T11:00:00Z', playerCount: 2,
        players: [{seat: 1, playerId: 5, name: 'Ann', nameInGame: 'Ann', totalScore: 12}, {seat: 2, playerId: 6, name: 'Ben', nameInGame: 'Ben', totalScore: 2}],
        rounds: [{roundNo: 1, cards: 2, dealerSeat: 2, entries: [entry(1, 1, 1), entry(2, 0, 1)]}],
    })
    const open = () => withRouter(null, '/games/3/rounds/1/edit', (
        <Routes><Route path="/games/:gameId/rounds/:roundNo/edit" element={<EditRound/>}/><Route path="*" element={<Where/>}/></Routes>))
    const pick = async (label: string, number: number) => {
        fireEvent.click(await screen.findByRole('button', {name: label}))
        fireEvent.click(await screen.findByRole('button', {name: new RegExp(`^(Call|Won) ${number}$`)}))
    }

    test('it opens on the saved numbers; a rule breaking edit names the rule and cannot be saved', async () => {
        m.getGame.mockResolvedValue(game())
        open()
        expect(await screen.findByText('Round 1 · 2 cards')).toBeTruthy()
        const save = screen.getByRole('button', {name: 'Save round'}) as HTMLButtonElement
        expect(save.disabled).toBe(true) // nothing changed
        await pick('Won for Ben: 1', 2) // tricks 1 + 2 = 3, but 2 cards
        expect((await screen.findByRole('alert')).textContent).toMatch(/Tricks add up to 3, but there are 2 cards/)
        expect(save.disabled).toBe(true)
        expect(m.saveRound).not.toHaveBeenCalled()
    })

    test('a valid correction shows "was", warns when the winner changes, and sends the whole round', async () => {
        m.getGame.mockResolvedValue(game())
        m.saveRound.mockResolvedValue(game())
        open()
        await screen.findByText('Round 1 · 2 cards')
        await pick('Won for Ann: 1', 0)  // Ann 0 tricks, Ben 1: tricks add up to 1 -> broken for now
        await pick('Won for Ben: 1', 2)  // Ann 0, Ben 2
        expect(screen.getByText('was 12')).toBeTruthy()
        expect((await screen.findByRole('alert')).textContent).toMatch(/This changes the winner: Ben on 4/)
        fireEvent.click(screen.getByRole('button', {name: 'Save round'}))
        await waitFor(() => expect(m.saveRound).toHaveBeenCalledWith(3, 1, [{seat: 1, calls: 1, tricks: 0}, {seat: 2, calls: 0, tricks: 2}]))
        await waitFor(() => expect(screen.getByTestId('at').textContent).toBe('/history/3'))
    })

    test('clearing asks first and says a finished game stops being finished', async () => {
        m.getGame.mockResolvedValue(game())
        m.clearRound.mockResolvedValue({...game(), status: 'abandoned'})
        open()
        fireEvent.click(await screen.findByRole('button', {name: 'Clear this round'}))
        const sheet = await screen.findByRole('alertdialog')
        expect(within(sheet).getByText(/stops being/)).toBeTruthy()
        expect(m.clearRound).not.toHaveBeenCalled()
        fireEvent.click(within(sheet).getByText('Clear round'))
        await waitFor(() => expect(m.clearRound).toHaveBeenCalledWith(3, 1))
    })

    test('a refused save keeps the screen and shows the server\'s message', async () => {
        m.getGame.mockResolvedValue(game())
        m.saveRound.mockRejectedValue({response: {data: {msg: 'The tricks add up to 1, but there are 2 cards.'}}})
        open()
        await screen.findByText('Round 1 · 2 cards')
        await pick('Call for Ann: 1', 0) // calls 0 + 0: fine; tricks unchanged
        fireEvent.click(screen.getByRole('button', {name: 'Save round'}))
        expect((await screen.findAllByText(/The tricks add up to 1/))[0]).toBeTruthy()
        expect(screen.queryByTestId('at')).toBeNull()
    })
})
