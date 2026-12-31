import {render, screen} from '@testing-library/react';
import {MemoryRouter} from "react-router-dom";
import {GameData, Position} from "./autoplayFlow";
import {DealView} from "./StepViews";

const data: GameData = {
    playerNames: ['Uma', 'Vic', 'Wes'],
    dealers: [{roundno: 1, cards: 1, dealerplayer: '2'}],
    calls: [], tricks: [], scores: []
}
const deal: Position = {round: 1, kind: 'deal', player: 0}
const show = (dealerPicked: boolean) => render(
    <MemoryRouter><DealView data={data} pos={deal} dealerPicked={dealerPicked} onPickDealer={jest.fn()}/></MemoryRouter>)

describe('DealView in round 1', () => {
    it('does not ask again when the dealer is already chosen (on the setup screen)', () => {
        show(true)
        expect(screen.queryByText('Who deals first?')).toBeNull()
        expect(screen.getByText('Vic deals')).toBeTruthy()
    })

    it('still asks when nobody has chosen the dealer yet', () => {
        show(false)
        expect(screen.getByText('Who deals first?')).toBeTruthy()
    })
})
