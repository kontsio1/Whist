import {render, screen, waitFor, within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter} from "react-router-dom";
import api from "../../api";
import {GameData} from "../Autoplay/autoplayFlow";
import {WinnerScreen} from "./WinnerScreen";

jest.mock("../../api", () => ({__esModule: true, default: {post: jest.fn(), get: jest.fn()}}))

const game = (names: string[], totals: number[], firstDealer = 1): GameData => ({
    gameId: 9,
    playerIds: names.map((_, i) => 100 + i),
    playerNames: names,
    dealers: [{roundno: 1, cards: 1, dealerplayer: String(firstDealer)}],
    calls: [],
    tricks: [{roundno: 1, ...Object.fromEntries(names.map((_, i) => [`player${i + 1}`, 1]))}],
    scores: [{roundno: 1, ...Object.fromEntries(totals.map((t, i) => [`player${i + 1}`, t]))}]
} as unknown as GameData)

const show = (data: GameData, onRematched = jest.fn()) => {
    render(<MemoryRouter><WinnerScreen data={data} onRematched={onRematched}/></MemoryRouter>)
    return onRematched
}

beforeEach(() => {
    jest.clearAllMocks()
    ;(api.post as jest.Mock).mockResolvedValue({data: {id: 55}}) // POST /games answers with the new game
    ;(api.get as jest.Mock).mockResolvedValue({data: {total: 1, games: [{id: 9, status: 'finished'}]}}) // this game is the newest
})

it('names the winner, the margin and the rounds, and lists the others', () => {
    show(game(['Ann', 'Ben', 'Cat', 'Dan', 'Eve'], [2, 12, 4, 10, 0]))
    expect(screen.getByRole('heading')).toHaveTextContent('Ben wins')
    expect(screen.getByText('by 2 points · 1 round')).toBeInTheDocument()
    const others = screen.getByRole('list', {name: 'Other players'})
    expect(others).toHaveTextContent(/4th.*Ann.*2/)
    expect(others).toHaveTextContent(/5th.*Eve.*0/)
})

it('shares the crown and the step in a tie', () => {
    show(game(['Ann', 'Ben', 'Cat'], [12, 12, 4]))
    expect(screen.getByRole('heading')).toHaveTextContent('Ann and Ben win')
    expect(screen.getByText('tied on 12 points · 1 round')).toBeInTheDocument()
    expect(screen.getAllByText('1st')).toHaveLength(2)
})

it('shows two steps for two players', () => {
    show(game(['Ann', 'Ben'], [4, 12]))
    expect(screen.getByRole('list', {name: 'Top three'}).children).toHaveLength(2)
    expect(screen.queryByRole('list', {name: 'Other players'})).toBeNull()
})

it('goes where the buttons say', () => {
    show(game(['Ann', 'Ben'], [4, 12]))
    expect(screen.getByRole('link', {name: 'New players'})).toHaveAttribute('href', '/setup')
    expect(screen.getByRole('link', {name: 'Statistics'})).toHaveAttribute('href', '/stats/9')
    expect(screen.getByRole('link', {name: 'See the scoresheet'})).toHaveAttribute('href', '/game/9')
})

it('starts a rematch with the same players and the dealer one seat on', async () => {
    const done = show(game(['Ann', 'Ben', 'Cat'], [4, 12, 2], 3))
    await userEvent.click(screen.getByRole('button', {name: 'Rematch, same players'}))
    await waitFor(() => expect(done).toHaveBeenCalledWith(55))
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(api.post).toHaveBeenCalledWith('/games', {players: [100, 101, 102], firstToDeal: 1}, expect.anything())
})

it('asks first when a newer game is in progress, because a rematch keeps it as abandoned', async () => {
    ;(api.get as jest.Mock).mockResolvedValue({data: {total: 2, games: [{id: 12, status: 'in_progress'}]}})
    const done = show(game(['Ann', 'Ben'], [4, 12]))
    await userEvent.click(screen.getByRole('button', {name: 'Rematch, same players'}))
    expect(await screen.findByRole('status')).toHaveTextContent('keeps it as abandoned')
    expect(api.post).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', {name: 'Rematch anyway'}))
    await waitFor(() => expect(done).toHaveBeenCalledWith(55))
    expect(api.post).toHaveBeenCalledTimes(1)
})

it('says so when the rematch fails, and tries again with the same dealer', async () => {
    ;(api.post as jest.Mock).mockRejectedValueOnce(new Error('down'))
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const done = show(game(['Ann', 'Ben', 'Cat'], [4, 12, 2], 1))
    await userEvent.click(screen.getByRole('button', {name: 'Rematch, same players'}))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not start the rematch')
    await userEvent.click(screen.getByRole('button', {name: 'Rematch, same players'}))
    await waitFor(() => expect(done).toHaveBeenCalledWith(55))
    expect(api.post).toHaveBeenLastCalledWith('/games', {players: [100, 101, 102], firstToDeal: 2}, expect.anything())
})

it('keeps players level for first side by side, in table order', () => {
    show(game(['Ann', 'Ben', 'Cat'], [12, 12, 4]))
    const pods = within(screen.getByRole('list', {name: 'Top three'})).getAllByRole('listitem')
    expect(pods.map((p) => p.textContent)).toEqual([expect.stringContaining('Ann'), expect.stringContaining('Ben'), expect.stringContaining('Cat')])
})

describe('motion', () => {
    const original = window.matchMedia
    afterEach(() => { window.matchMedia = original })
    const prefersReduced = (reduced: boolean) => {
        window.matchMedia = (() => ({matches: reduced, addEventListener: () => undefined, removeEventListener: () => undefined})) as never
    }
    it('lets the confetti fall normally', () => {
        prefersReduced(false)
        show(game(['Ann', 'Ben'], [4, 12]))
        expect(screen.getByTestId('confetti')).toBeInTheDocument()
    })
    it('draws no confetti when the person prefers reduced motion', () => {
        prefersReduced(true)
        show(game(['Ann', 'Ben'], [4, 12]))
        expect(screen.queryByTestId('confetti')).toBeNull()
    })
})

it('says it is a draw when everyone is level, with a crown for each', () => {
    show(game(['Ann', 'Ben'], [8, 8]))
    expect(screen.getByRole('heading')).toHaveTextContent('It\u2019s a draw')
    expect(screen.getByText('tied on 8 points · 1 round')).toBeInTheDocument()
})

