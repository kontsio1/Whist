import React from "react";
import {render, screen, waitFor} from "@testing-library/react";
import {AchievementLayer} from "./AchievementLayer";
import {markPlayed, useEndMedals} from "./useAchievements";
import {loadCareerGames} from "../../Utils/careerData";
import {GameRows} from "../../Utils/gamesApi";

jest.mock("../../Utils/careerData", () => ({loadCareerGames: jest.fn()}))

// Ann wins game 9; her first win is bronze Champion, and only the end-of-game medals come on the end screen
const finished = (status: GameRows['status']): GameRows => ({
    gameId: 9, status, playerIds: [10, 11], names: ['Ann', 'Ben'], dealers: [],
    calls: [{roundno: 1, player1: 1, player2: 0}] as never, tricks: [{roundno: 1, player1: 1, player2: 0}] as never,
    scores: [{roundno: 1, player1: 12, player2: 10}] as never,
})
const End = ({id, done = true}: { id: number, done?: boolean }) => <AchievementLayer events={useEndMedals(id, done)}/>

beforeAll(() => {
    window.matchMedia = window.matchMedia || ((query: string) => ({
        matches: false, media: query, onchange: null, addListener: jest.fn(), removeListener: jest.fn(),
        addEventListener: jest.fn(), removeEventListener: jest.fn(), dispatchEvent: jest.fn(),
    })) as unknown as typeof window.matchMedia
})
beforeEach(() => { window.sessionStorage.clear(); window.localStorage.clear(); (loadCareerGames as jest.Mock).mockReset().mockResolvedValue([finished('finished')]) })

test('the end-of-game medals of a game played here come on its end screen, once', async () => {
    markPlayed(9)
    const {unmount} = render(<React.StrictMode><End id={9}/></React.StrictMode>)
    await waitFor(() => expect(screen.getByTestId('achievement')).toHaveTextContent('Champion'))
    expect(screen.getAllByTestId('achievement')).toHaveLength(1)
    unmount()
    render(<End id={9}/>)                                                  // the end screen opened again: not shown again
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByTestId('achievement')).toBeNull()
})

test('nothing comes for a game that was not played here (history, a link), one that is not finished, or a server that cannot answer', async () => {
    render(<End id={9}/>)
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByTestId('achievement')).toBeNull()
    markPlayed(9)
    render(<End id={9} done={false}/>)
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByTestId('achievement')).toBeNull()
    jest.spyOn(console, 'error').mockImplementation(() => {});
    (loadCareerGames as jest.Mock).mockRejectedValue(new Error('down'))
    render(<End id={9}/>)
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByTestId('achievement')).toBeNull()
})
