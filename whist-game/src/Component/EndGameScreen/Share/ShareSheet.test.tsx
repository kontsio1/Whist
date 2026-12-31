import {render, screen, waitFor} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter} from "react-router-dom";
import {GameData} from "../../Autoplay/autoplayFlow";
import {WinnerScreen} from "../WinnerScreen";
import {renderCard} from "./drawCard";

jest.mock("../../../api", () => ({__esModule: true, default: {post: jest.fn(), get: jest.fn()}}))
jest.mock("./drawCard", () => ({...jest.requireActual("./drawCard"), renderCard: jest.fn()}))

const data = {
    gameId: 9, playerIds: [1, 2], playerNames: ['Ann', 'Ben'],
    dealers: [{roundno: 1, cards: 1, dealerplayer: '1'}],
    calls: [{roundno: 1, player1: 1, player2: 0}], tricks: [{roundno: 1, player1: 1, player2: 0}],
    scores: [{roundno: 1, player1: 12, player2: 10}],
} as unknown as GameData

const open = async () => {
    render(<MemoryRouter><WinnerScreen data={data} onRematched={jest.fn()}/></MemoryRouter>)
    await userEvent.click(screen.getByRole('button', {name: 'Share results'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Save image'})).toBeEnabled()) // the card is drawn
    return screen.getByRole('dialog', {name: 'Share results'})
}

beforeEach(() => {
    HTMLCanvasElement.prototype.toBlob = jest.fn(cb => cb(new Blob(['x'])))
    ;(renderCard as jest.Mock).mockResolvedValue(undefined)
}) // CRA resets mocks between tests

afterEach(() => {
    delete (navigator as unknown as Record<string, unknown>).share
    delete (navigator as unknown as Record<string, unknown>).canShare
})

it('opens a sheet from the end screen, draws the Podium first and switches to Highlights', async () => {
    await open()
    expect(screen.getByRole('button', {name: 'Podium'})).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(renderCard).toHaveBeenLastCalledWith('podium', expect.anything(), expect.anything()))
    await userEvent.click(screen.getByRole('button', {name: 'Highlights'}))
    await waitFor(() => expect(renderCard).toHaveBeenLastCalledWith('highlights', expect.anything(), expect.anything()))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Save image'})).toBeEnabled())
})

it('offers Share image only where the browser can share a file', async () => {
    await open()
    expect(screen.queryByRole('button', {name: 'Share image'})).toBeNull()
    expect(screen.getByRole('button', {name: 'Save image'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Copy as text'})).toBeInTheDocument()
})

it('offers Share image when canShare says yes', async () => {
    Object.assign(navigator, {share: jest.fn(), canShare: jest.fn().mockReturnValue(true)})
    await open()
    expect(screen.getByRole('button', {name: 'Share image'})).toBeInTheDocument()
})

it('copies the result as text', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined)
    Object.assign(navigator, {clipboard: {writeText}})
    await open()
    await userEvent.click(screen.getByRole('button', {name: 'Copy as text'}))
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Ann wins! by 2 points'))
    expect(await screen.findByText('Copied as text')).toBeInTheDocument()
})

it('copies the old way where there is no clipboard API, and says so when that fails too', async () => {
    Object.assign(navigator, {clipboard: undefined})
    const exec = jest.fn().mockReturnValue(true)
    ;(document as unknown as Record<string, unknown>).execCommand = exec
    await open()
    await userEvent.click(screen.getByRole('button', {name: 'Copy as text'}))
    expect(exec).toHaveBeenCalledWith('copy')
    expect(await screen.findByText('Copied as text')).toBeInTheDocument()
    exec.mockReturnValue(false)
    await userEvent.click(screen.getByRole('button', {name: 'Copy as text'}))
    expect(await screen.findByText(/Could not copy/)).toBeInTheDocument()
})

it('closes with the X, the shade and Escape, and gives focus back to the button', async () => {
    await open()
    await userEvent.click(screen.getByRole('button', {name: 'Close'}))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', {name: 'Share results'})).toHaveFocus()
    await userEvent.click(screen.getByRole('button', {name: 'Share results'}))
    await userEvent.click(screen.getByTestId('share-scrim'))
    expect(screen.queryByRole('dialog')).toBeNull()
    await userEvent.click(screen.getByRole('button', {name: 'Share results'}))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
})
