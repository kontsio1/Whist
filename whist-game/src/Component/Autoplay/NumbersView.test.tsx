import {fireEvent, render, screen} from '@testing-library/react';
import {entryState, GameData, Position} from "./autoplayFlow";
import {NumbersView} from "./NumbersView";

// two cards, Cy and Ann called 1 and 0, so Bob (the dealer, last to call) may not call 1
const data: GameData = {
    gameId: 1, playerIds: [1, 2, 3], playerNames: ['Ann', 'Bob', 'Cy'],
    dealers: [{roundno: 1, cards: 1, dealerplayer: '1'}, {roundno: 2, cards: 2, dealerplayer: '2'}],
    calls: [{roundno: 2, player3: 1, player1: 0}],
    tricks: [{roundno: 2, player3: 2}],
    scores: []
}
const call: Position = {round: 2, kind: 'call', player: 2}
const trick: Position = {round: 2, kind: 'trick', player: 1}

const view = (pos: Position, onPick = jest.fn(), shown?: number) => {
    render(<NumbersView data={data} pos={pos} entry={entryState(data, pos)} shown={shown} onPick={onPick}/>)
    return onPick
}

describe('NumbersView', () => {
    it('offers 0 to the number of cards and reports the tapped number', () => {
        const onPick = view(call)
        expect(screen.getAllByRole('button')).toHaveLength(3)
        fireEvent.click(screen.getByRole('button', {name: '2'}))
        expect(onPick).toHaveBeenCalledWith(2)
    })

    it('shows the forbidden call, and refuses it with a message instead of picking it', () => {
        const onPick = view(call)
        expect(screen.getByText('Dealer rule: not 1')).toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', {name: '1 is not allowed'}))
        expect(onPick).not.toHaveBeenCalled()
        expect(screen.getByText("1 isn't allowed")).toBeInTheDocument()
    })

    it('greys the tricks that are more than what is left, and refuses them', () => {
        // Cy took both tricks, so Ann can only have taken none
        const onPick = view(trick)
        fireEvent.click(screen.getByRole('button', {name: '1'}))
        expect(onPick).not.toHaveBeenCalled()
        expect(screen.getByText('Only 0 tricks left')).toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', {name: '0'}))
        expect(onPick).toHaveBeenCalledWith(0)
    })

    it('marks the chosen number and previews the points of a trick', () => {
        view(trick, jest.fn(), 0)
        expect(screen.getByRole('button', {name: '0'})).toHaveAttribute('aria-pressed', 'true')
        expect(screen.getByText('Exact call')).toBeInTheDocument()
        expect(screen.getByText('+10')).toBeInTheDocument()
    })
})
