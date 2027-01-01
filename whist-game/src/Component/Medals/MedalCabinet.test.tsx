import {fireEvent, render, screen, waitFor} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {MedalCabinet} from "./MedalCabinet";
import {MedalsScreen} from "./MedalsScreen";
import {GameRows} from "../../Utils/gamesApi";
import {loadCareerGames} from "../../Utils/careerData";
import {el} from "../../i18n/el";
import {en} from "../../i18n/en";

jest.mock("../../Utils/careerData")
const mockLoad = loadCareerGames as jest.Mock

// a finished 2-player game: Ann (id 1) calls and wins 4 in every round, Ben (id 2) misses every call by one
const game = (gameId: number, rounds = 1, status: GameRows['status'] = 'finished'): GameRows => ({
    gameId, status, playerIds: [1, 2], names: ['Ann', 'Ben'],
    dealers: Array.from({length: rounds}, (_, r) => ({roundno: r + 1, cards: 7, dealerplayer: '1'})),
    calls: Array.from({length: rounds}, (_, r) => ({roundno: r + 1, player1: 4, player2: 1})) as any,
    tricks: Array.from({length: rounds}, (_, r) => ({roundno: r + 1, player1: 4, player2: 0})) as any,
    scores: [],
})
const cabinet = (games: GameRows[], playerId = 1) => render(<MemoryRouter><MedalCabinet playerId={playerId} games={games} playerName={'Ann'}/></MemoryRouter>)

test('shows nine medals with their tier and the closest next medal on top', () => {
    cabinet([game(1)])
    expect(screen.getAllByRole('button')).toHaveLength(9)
    expect(screen.getByRole('button', {name: 'Champion, Bronze, 1 of 5 for the next tier'})).toBeTruthy()
    expect(screen.getByRole('button', {name: 'Lionheart, Bronze, 1 of 10 for the next tier'})).toBeTruthy()
    expect(screen.getByRole('button', {name: 'Regular, Locked, 1 of 5 for the next tier'})).toBeTruthy()
    expect(screen.getByText('Closest next medal')).toBeTruthy()
    // Sharpshooter 1 of 5, Regular 1 of 5, Champion 1 of 5 (silver): a tie, so the first in order: Champion to silver
    expect(screen.getByText(/Champion · Silver/)).toBeTruthy()
    expect(screen.getByText(/4 to go · games won/)).toBeTruthy()
})

test('a player with no games has nine locked medals and Champion first to chase', () => {
    cabinet([], 7)
    expect(screen.getByRole('button', {name: 'Champion, Locked, 0 of 1 for the next tier'})).toBeTruthy()
    expect(screen.getByText(/Champion · Bronze/)).toBeTruthy()
})

test('tapping a medal celebrates it: name, rule, count and tiers; Close and Escape leave', () => {
    cabinet([game(1)])
    const medal = screen.getByRole('button', {name: 'Lionheart, Bronze, 1 of 10 for the next tier'})
    fireEvent.click(medal)
    const dialog = screen.getByRole('dialog', {name: 'Lionheart medal'})
    expect(dialog.textContent).toContain('Ann · Bronze')
    expect(dialog.textContent).toContain('Calls of 4 or more made: 1')
    expect(dialog.textContent).toContain('Bronze 1 · Silver 10 · Gold 25')
    expect(dialog.querySelectorAll('.conf').length).toBeGreaterThan(0)
    expect(document.activeElement).toBe(screen.getByRole('button', {name: 'Close'}))
    fireEvent.click(screen.getByRole('button', {name: 'Close'}))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(medal)
    fireEvent.click(medal)
    fireEvent.keyDown(document, {key: 'Escape'})
    expect(screen.queryByRole('dialog')).toBeNull()
})

test('Tab inside the celebration stays on Close', () => {
    cabinet([game(1)])
    fireEvent.click(screen.getByRole('button', {name: /^Lionheart/}))
    const closeBtn = screen.getByRole('button', {name: 'Close'})
    expect(fireEvent.keyDown(document, {key: 'Tab'})).toBe(false) // default prevented
    expect(document.activeElement).toBe(closeBtn)
})

test('a locked medal can be opened too, without confetti', () => {
    cabinet([game(1)])
    fireEvent.click(screen.getByRole('button', {name: /^Zen master, Locked/}))
    expect(screen.getByRole('dialog').textContent).toContain('Locked')
    expect(screen.getByRole('dialog').querySelectorAll('.conf')).toHaveLength(0)
})

test('Greek names every medal and rule, with the same keys as English', () => {
    const ids = ['champion', 'sharpshooter', 'lionheart', 'zen', 'comeback', 'highRoller', 'soClose', 'spoon', 'regular']
    ids.forEach(id => {
        expect((el as Record<string, any>)[`medal.${id}`]).toBeTruthy()
        expect((el as Record<string, any>)[`medal.${id}.rule`]).toBeTruthy()
        expect((en as Record<string, any>)[`medal.${id}`]).toBeTruthy()
    })
})

test('the medals page loads the games, lists the players most games first and switches player', async () => {
    mockLoad.mockResolvedValue([game(1), game(2)])
    render(<MemoryRouter><MedalsScreen/></MemoryRouter>)
    expect(await screen.findByRole('button', {name: 'Champion, Bronze, 2 of 5 for the next tier'})).toBeTruthy() // Ann: two wins
    fireEvent.click(screen.getByRole('button', {name: 'Ben'}))
    expect(screen.getByRole('button', {name: 'Champion, Locked, 0 of 1 for the next tier'})).toBeTruthy()
    expect(screen.getByRole('button', {name: 'Ben'}).getAttribute('aria-pressed')).toBe('true')
})

test('the medals page says so when the games cannot be loaded, and retries', async () => {
    mockLoad.mockRejectedValueOnce(new Error('down')).mockResolvedValue([game(1)])
    render(<MemoryRouter><MedalsScreen/></MemoryRouter>)
    expect(await screen.findByText('The medals could not be loaded.', {}, {timeout: 6000})).toBeTruthy()
    fireEvent.click(screen.getByRole('button', {name: 'Try again'}))
    await waitFor(() => expect(screen.getAllByRole('button', {name: /Champion/}).length).toBeGreaterThan(0), {timeout: 6000})
}, 15000)

test('the medals page with no finished game shows the empty text', async () => {
    mockLoad.mockResolvedValue([game(1, 1, 'abandoned')])
    render(<MemoryRouter><MedalsScreen/></MemoryRouter>)
    expect(await screen.findByText(/No games yet/, {}, {timeout: 6000})).toBeTruthy()
})
