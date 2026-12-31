import {fireEvent, render, screen} from "@testing-library/react";
import {NumberPicker} from "./NumberPicker";
import {SheetRound} from "./gameSheet";

// 3 players, 5 cards: Ann and Ben have called 2 and 2, Cy (the last to call) has not
const round = (overrides: Partial<SheetRound['cells'][number]> = {}): SheetRound => ({
    roundNo: 4, cards: 5, dealer: 2, issues: {},
    cells: [{call: 2, won: null, points: null}, {call: 2, won: null, points: null}, {call: null, won: null, points: null, ...overrides}],
})

const picker = (r: SheetRound, player: number, onPick = jest.fn(), onClose = jest.fn(), wonAllowed = true) => render(
    <NumberPicker round={r} player={player} playerName='Cy' avatarColor='#046865' wonAllowed={wonAllowed} anchor={null} container={null}
                  onPick={onPick} onClose={onClose}/>)

test('a cell with no call shows only the Call row, and the number that makes the calls add up is greyed with the reason', () => {
    picker(round(), 2)
    expect(screen.getAllByRole('button', {name: /^Call \d$/})).toHaveLength(6)
    expect(screen.queryByRole('button', {name: /^Won/})).toBeNull()
    expect((screen.getByRole('button', {name: 'Call 1'}) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', {name: 'Call 0'}) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.getByText(/can't call 1/)).toBeTruthy()
})

test('tapping a number hands over the row and the number', () => {
    const onPick = jest.fn()
    picker(round(), 2, onPick)
    fireEvent.click(screen.getByRole('button', {name: 'Call 3'}))
    expect(onPick).toHaveBeenCalledWith('call', 3)
})

test('a cell with a call shows Call and Won; the close button and Escape close it', () => {
    const onClose = jest.fn()
    picker(round({call: 0}), 2, jest.fn(), onClose)
    expect(screen.getByRole('button', {name: 'Won 5'})).toBeTruthy()
    expect(screen.getByRole('button', {name: 'Call 0'}).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', {name: 'close'}))
    fireEvent.keyDown(document, {key: 'Escape'})
    expect(onClose).toHaveBeenCalledTimes(2)
})

test('a tap outside closes it, a tap on a cell does not (that cell moves the picker)', () => {
    const onClose = jest.fn()
    picker(round(), 2, jest.fn(), onClose)
    const cell = document.body.appendChild(document.createElement('button'))
    cell.setAttribute('data-cell', '')
    fireEvent.pointerDown(cell)
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.pointerDown(document.body)
    expect(onClose).toHaveBeenCalledTimes(1)
})

test('no Won row while the server would refuse the round\'s tricks', () => {
    picker(round({call: 0}), 2, jest.fn(), jest.fn(), false)
    expect(screen.queryByRole('button', {name: /^Won/})).toBeNull()
})
