import {ChakraProvider} from "@chakra-ui/react";
import {fireEvent, render, screen, waitFor} from "@testing-library/react";
import {CallsAndTricksModal} from "./CallsAndTricksModal";

// the dialog imports a type from the game screen, which pulls in axios (ESM); stand the api in
jest.mock("../../api", () => ({__esModule: true, default: {get: jest.fn(), post: jest.fn()}}))

// jsdom has no matchMedia, which Chakra's breakpoint hooks need
beforeAll(() => {
    window.matchMedia = window.matchMedia || ((query: string) => ({
        matches: false, media: query, onchange: null, addListener: jest.fn(), removeListener: jest.fn(),
        addEventListener: jest.fn(), removeEventListener: jest.fn(), dispatchEvent: jest.fn(),
    })) as unknown as typeof window.matchMedia
})

const rules = {cards: 5, otherCalls: [1, 2], otherTricks: [], currentTrick: undefined}

const dialog = (isOpen: boolean, overrides: Partial<Parameters<typeof CallsAndTricksModal>[0]> = {}) => (
    <ChakraProvider>
        <CallsAndTricksModal isOpen={isOpen} onClose={jest.fn()} addCall={jest.fn().mockResolvedValue(true)}
                             addTrick={jest.fn().mockResolvedValue(true)} selectedCell={{roundNo: 1, player: 'player3'}}
                             setSelectedCell={jest.fn()} rules={rules} {...overrides}/>
    </ChakraProvider>
)

const value = () => (screen.getByRole('spinbutton') as HTMLInputElement).value

test('the dialog starts at 0 every time it is opened, not at the last value', async () => {
    const {rerender} = render(dialog(true))
    fireEvent.change(screen.getByRole('spinbutton'), {target: {value: '3'}})
    expect(value()).toBe('3')

    rerender(dialog(false))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    rerender(dialog(true))
    expect(value()).toBe('0')
})

test('the last caller is told which call is not allowed, and a refused call is not sent', () => {
    const addCall = jest.fn().mockResolvedValue(true)
    render(dialog(true, {addCall}))
    // calls so far add up to 3 of 5 cards, so the last caller may not call 2
    expect(screen.getByText(/can't call 2/)).toBeInTheDocument()
    fireEvent.change(screen.getByRole('spinbutton'), {target: {value: '2'}})
    fireEvent.click(screen.getByRole('button', {name: 'Calls'}))
    expect(addCall).not.toHaveBeenCalled()
    expect(screen.getByText(/Can't call 2/)).toBeInTheDocument()
})

test('the dialog stays open when the value could not be saved', async () => {
    const onClose = jest.fn()
    const addCall = jest.fn().mockResolvedValue(false)
    render(dialog(true, {addCall, onClose}))
    fireEvent.change(screen.getByRole('spinbutton'), {target: {value: '1'}})
    fireEvent.click(screen.getByRole('button', {name: 'Calls'}))
    await waitFor(() => expect(addCall).toHaveBeenCalledWith(1, {roundNo: 1, player: 'player3'}))
    // the spinner goes away (the buttons come back) only after the save has resolved, so the close would have happened by now
    await waitFor(() => expect(screen.getByRole('button', {name: 'Calls'})).toBeInTheDocument())
    expect(onClose).not.toHaveBeenCalled()
})

test('the dialog closes once the value is saved', async () => {
    const onClose = jest.fn()
    render(dialog(true, {onClose}))
    fireEvent.change(screen.getByRole('spinbutton'), {target: {value: '1'}})
    fireEvent.click(screen.getByRole('button', {name: 'Calls'}))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
})

test('a typed number that is too big is kept (and refused), not clamped to another number on blur', () => {
    const addCall = jest.fn().mockResolvedValue(true)
    render(dialog(true, {addCall}))
    const field = screen.getByRole('spinbutton')
    fireEvent.change(field, {target: {value: '7'}})
    fireEvent.blur(field)
    expect(value()).toBe('7')
    fireEvent.click(screen.getByRole('button', {name: 'Calls'}))
    expect(addCall).not.toHaveBeenCalled()
    expect(screen.getByText(/whole number between 0 and 5/)).toBeInTheDocument()
})
