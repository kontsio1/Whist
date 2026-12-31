import {render, screen} from '@testing-library/react';
import {MemoryRouter} from "react-router-dom";
import {GameData, Position} from "./autoplayFlow";
import {DealView} from "./StepViews";

const data: GameData = {
    gameId: 1, playerIds: [1, 2, 3], playerNames: ['Uma', 'Vic', 'Wes'],
    dealers: [{roundno: 1, cards: 1, dealerplayer: '2'}],
    calls: [], tricks: [], scores: []
}
const deal: Position = {round: 1, kind: 'deal', player: 0}

describe('DealView in round 1', () => {
    it('says who deals and who calls first', () => {
        render(<MemoryRouter><DealView data={data} pos={deal}/></MemoryRouter>)
        expect(screen.queryByText('Who deals first?')).toBeNull()
        expect(screen.getByText('Vic deals')).toBeTruthy()
        expect(screen.getByText('Hand out the cards, then Wes calls first.')).toBeTruthy()
    })
})
