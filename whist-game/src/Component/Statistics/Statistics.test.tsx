import {fireEvent, render, screen, waitFor, within} from "@testing-library/react";
import {ChakraProvider} from "@chakra-ui/react";
import {MemoryRouter, Route, Routes, useLocation} from "react-router-dom";
import {StatisticsLanding, currentGame} from "./StatisticsLanding";
import {AllTime} from "./AllTime";
import {PlayerCareer} from "./PlayerCareer";
import {loadCareerGames} from "../../Utils/careerData";
import {getPlayerSummary, PlayerSummary} from "../../Utils/gamesApi";
import {ALL, G1, G2, G3, G4} from "../../Utils/careerFixture";

jest.mock("../Loaders/Loading", () => ({...jest.requireActual("../Loaders/Loading"), useMinLoop: (loading: boolean) => loading}))
jest.mock("../../Utils/careerData")
jest.mock("../../Utils/gamesApi")
// the score race pulls in d3, which is ESM-only and not what is under test here
jest.mock("../EndGameScreen/Visuals/Insights/ScoreRace", () => ({ScoreRace: () => null}))
const mockGames = loadCareerGames as jest.Mock
const mockSummary = getPlayerSummary as jest.Mock

beforeAll(() => {
    window.matchMedia = window.matchMedia || ((q: string) => ({matches: false, media: q, addListener: jest.fn(), removeListener: jest.fn(),
        addEventListener: jest.fn(), removeEventListener: jest.fn(), onchange: null, dispatchEvent: jest.fn()}) as any)
})

const summary = (id: number, name: string, over: Partial<PlayerSummary> = {}): PlayerSummary =>
    ({id, name, anonymised: false, gamesPlayed: 3, finishedGames: 3, wins: 2, averageScore: 22.7, best: null, worst: null, ...over})
beforeEach(() => {
    mockGames.mockReset().mockResolvedValue(ALL)
    mockSummary.mockReset().mockImplementation(async (id: number) => summary(id, ['', 'Ann', 'Ben', 'Cat'][id]))
})

const Where = () => <div data-testid={'where'}>{useLocation().pathname}</div>
const renderAt = (path: string) => render(
    <ChakraProvider><MemoryRouter initialEntries={[path]}><Where/>
        <Routes>
            <Route path="/statistics" element={<StatisticsLanding/>}/>
            <Route path="/all-time" element={<AllTime/>}/>
            <Route path="/players/:playerId" element={<PlayerCareer/>}/>
            <Route path="*" element={<div>elsewhere</div>}/>
        </Routes></MemoryRouter></ChakraProvider>)
const where = () => screen.getByTestId('where').textContent

// ---------------------------------------------------------------- landing

test('the current game is the one in progress, else the newest', () => {
    expect(currentGame(ALL)?.gameId).toBe(5)
    expect(currentGame([G1, G3, G2])?.gameId).toBe(3)
    expect(currentGame([])).toBeNull()
})

describe('Statistics landing', () => {
    test('shows This game at once: the live game, its standings and a button to the full page', async () => {
        renderAt('/statistics')
        expect(await screen.findByText('Live · round 1 of 51')).toBeTruthy()
        expect(screen.getByRole('button', {name: 'This game', pressed: true})).toBeTruthy()
        expect(screen.getByText('Nobody has scored yet')).toBeTruthy()
        expect(screen.getByRole('link', {name: 'Open score race and players'}).getAttribute('href')).toBe('/stats/5')
    })

    test('with no game in progress, This game shows the last game: the winner, and every player with their points', async () => {
        mockGames.mockResolvedValue([G1, G2, G3])
        renderAt('/statistics')
        expect(await screen.findByText('Last game')).toBeTruthy()
        expect(screen.getByRole('heading', {name: 'Ann won with 16'})).toBeTruthy()
        expect(screen.getByText('16')).toBeTruthy()
        expect(screen.getByText('10')).toBeTruthy()
        expect(screen.getByRole('link', {name: 'Open score race and players'}).getAttribute('href')).toBe('/stats/3')
    })

    test('a game that was stopped is the last game, and says where it stopped', async () => {
        mockGames.mockResolvedValue([G1, G2, G3, G4])
        renderAt('/statistics')
        expect(await screen.findByText('Last game · stopped at round 2')).toBeTruthy()
        expect(screen.getByRole('heading', {name: 'Ann leads with 12'})).toBeTruthy()
    })

    test('All time switches at once, with the ranking by wins and a button to the full page', async () => {
        renderAt('/statistics')
        fireEvent.click(await screen.findByRole('button', {name: 'All time'}))
        expect(screen.getByText('3 games played')).toBeTruthy() // only the three finished games
        expect(screen.getByRole('heading', {name: 'Ben and Ann are on top with 2 wins'})).toBeTruthy()
        expect(screen.getAllByText('2 wins')).toHaveLength(2)
        expect(screen.getByText('0 wins')).toBeTruthy()
        fireEvent.click(screen.getByRole('link', {name: 'Open careers and rivals'}))
        expect(where()).toBe('/all-time')
        await screen.findByText('3 games played', {selector: '.hTitle span'})
    })

    test('the medal cabinet area shows the real medals of the first player and switches player', async () => {
        renderAt('/statistics')
        const cabinet = await screen.findByRole('region', {name: 'Medal cabinet'})
        expect(within(cabinet).getByText('Closest next medal')).toBeTruthy()
        expect(within(cabinet).getAllByRole('button', {name: /, (Locked|Bronze|Silver|Gold)/})).toHaveLength(9)
        fireEvent.click(within(cabinet).getByRole('button', {name: 'Cat'}))
        expect(within(cabinet).getByRole('button', {name: 'Cat'}).getAttribute('aria-pressed')).toBe('true')
        expect(within(cabinet).getByRole('button', {name: /^Champion, Locked/})).toBeTruthy() // Cat won nothing
    })

    test('nothing yet: both sides say so', async () => {
        mockGames.mockResolvedValue([])
        renderAt('/statistics')
        expect(await screen.findByText('No game yet')).toBeTruthy()
        fireEvent.click(screen.getByRole('button', {name: 'All time'}))
        expect(screen.getByText('No finished game yet')).toBeTruthy()
    })

    test('an abandoned game alone gives no all-time ranking (only finished games count)', async () => {
        mockGames.mockResolvedValue([G4])
        renderAt('/statistics')
        fireEvent.click(await screen.findByRole('button', {name: 'All time'}))
        expect(screen.getByText('No finished game yet')).toBeTruthy()
    })

    test('a server that cannot be reached can be asked again', async () => {
        mockGames.mockRejectedValueOnce(new Error('down'))
        jest.spyOn(console, 'log').mockImplementation(() => undefined)
        renderAt('/statistics')
        fireEvent.click(await screen.findByRole('button', {name: 'Try again'}))
        expect(await screen.findByText('Live · round 1 of 51')).toBeTruthy()
        expect(mockGames).toHaveBeenCalledTimes(2)
    })
})

// ---------------------------------------------------------------- all time

describe('All time', () => {
    test('ranks by wins with a podium, every row opening the career page', async () => {
        renderAt('/all-time')
        expect(await screen.findByText('3 games played')).toBeTruthy()
        const rows = screen.getAllByRole('link', {name: /^(Ben|Ann|Cat), Wins/})
        // the podium (second, first, third) and then the list (first, second, third)
        expect(rows.map(r => r.getAttribute('aria-label'))).toEqual([
            'Ann, Wins 2', 'Ben, Wins 2', 'Cat, Wins 0', 'Ben, Wins 2', 'Ann, Wins 2', 'Cat, Wins 0'])
        expect(rows.map(r => r.getAttribute('href'))).toEqual(['/players/1', '/players/2', '/players/3', '/players/2', '/players/1', '/players/3'])
        const first = rows[3]
        expect(first.textContent).toContain('2 games · 2 wins · average 29')
        fireEvent.click(first)
        expect(where()).toBe('/players/2')
        await screen.findByText('Ben', {selector: '.hTitle b'})
    })

    test('can rank by medals: the points of the medals each player holds', async () => {
        renderAt('/all-time')
        fireEvent.click(await screen.findByRole('button', {name: 'Medals'}))
        const rows = screen.getAllByRole('link', {name: /, Medals \d+$/})
        expect(rows).toHaveLength(6) // podium and list
        const points = rows.slice(3).map(r => Number(r.getAttribute('aria-label')!.split(' ').pop()))
        expect(points).toEqual([...points].sort((a, b) => b - a))
    })

    test('can rank by average score or by exact %', async () => {
        renderAt('/all-time')
        fireEvent.click(await screen.findByRole('button', {name: 'Average'}))
        expect(screen.getAllByRole('link', {name: /Average/}).map(l => l.getAttribute('aria-label')).slice(3)).toEqual(['Ben, Average 29', 'Ann, Average 22.7', 'Cat, Average 12'])
        fireEvent.click(screen.getByRole('button', {name: 'Exact'}))
        expect(screen.getAllByRole('link', {name: /Exact/}).map(l => l.getAttribute('aria-label')).slice(3)).toEqual(['Ben, Exact 83%', 'Ann, Exact 63%', 'Cat, Exact 40%'])
        expect(screen.getByRole('button', {name: 'Exact', pressed: true})).toBeTruthy()
    })

    test('with no finished game there is nothing to rank', async () => {
        mockGames.mockResolvedValue([G4])
        renderAt('/all-time')
        expect(await screen.findByText('No finished game yet')).toBeTruthy()
    })
})

// ---------------------------------------------------------------- the player career

describe('Player career', () => {
    const tile = (label: string) => screen.getByText(label, {selector: '.cTiles div'}).querySelector('b')!.textContent
    const openTab = (name: string) => fireEvent.click(screen.getByRole('tab', {name}))
    const panel = () => screen.getByRole('tabpanel')

    test('the six totals of Ann are counted from her three finished games (the abandoned one does not count)', async () => {
        renderAt('/players/1')
        expect(await screen.findByText('Ann', {selector: '.hTitle b'})).toBeTruthy()
        expect([tile('Games'), tile('Wins'), tile('Win rate'), tile('Avg score'), tile('Exact'), tile('Best')])
            .toEqual(['3', '2', '67%', '22.7', '63%', '34'])
        expect(screen.getByRole('tab', {name: 'Form', selected: true})).toBeTruthy()
    })

    test('the picker lists the players with finished games and moves to another career', async () => {
        renderAt('/players/1')
        const picker = await screen.findByRole('group', {name: 'Choose a player'})
        expect(within(picker).getAllByRole('button').map(b => b.textContent)).toEqual(['AAnn', 'BBen', 'CCat'])
        expect(within(picker).getByRole('button', {name: /Ann/, pressed: true})).toBeTruthy()
        fireEvent.click(within(picker).getByRole('button', {name: /Ben/}))
        expect(where()).toBe('/players/2')
        expect(await screen.findByText('Ben', {selector: '.hTitle b'})).toBeTruthy()
        expect([tile('Games'), tile('Wins'), tile('Win rate'), tile('Avg score'), tile('Exact'), tile('Best')]).toEqual(['2', '2', '100%', '29', '83%', '34'])
    })

    test('Form: the chart with every game, the finishing places and the last games newest first, each opening its game', async () => {
        renderAt('/players/1')
        await screen.findByText('Ann', {selector: '.hTitle b'})
        expect(within(panel()).getByRole('img', {name: /Score in each of 3 games, 18 in the first and 16 in the latest, best 34/})).toBeTruthy()
        expect(within(panel()).getByRole('img', {name: 'Finishing places: 1st 2, 2nd 1, 3rd 0 and 4th or lower 0'})).toBeTruthy()
        const last = within(panel()).getAllByRole('link')
        expect(last.map(l => l.getAttribute('href'))).toEqual(['/history/3', '/history/2', '/history/1'])
        expect(last[0].getAttribute('aria-label')).toBe('1st of 2, 50% exact, 16 points')
        expect(last[2].getAttribute('aria-label')).toBe('2nd of 2, 33% exact, 18 points')
    })

    test('Calls: success by number called, by round size, dealing or not, and how the misses split', async () => {
        renderAt('/players/1')
        await screen.findByText('Ann', {selector: '.hTitle b'})
        openTab('Calls')
        const lines = within(panel()).getAllByRole('img').map(l => l.getAttribute('aria-label'))
        expect(lines).toEqual([
            'Call 0 50%', 'Call 1 75%', 'Call 2 50%',   // 1 of 2, 3 of 4, 1 of 2
            '1–3 cards 63%',                            // 5 of 8
            'Dealing 75%', 'Not dealing 50%',
            'Of 8 rounds: won fewer than called 13%, exact 63%, won more than called 25%',
        ])
        expect(within(panel()).getByText('×4')).toBeTruthy() // Ann called 1 in four rounds
    })

    test('Rivals: nemesis, easiest rival and the head to head by games finished ahead', async () => {
        renderAt('/players/1')
        await screen.findByText('Ann', {selector: '.hTitle b'})
        openTab('Rivals')
        const cards = within(panel()).getAllByRole('link').slice(0, 2)
        expect(cards[0].textContent).toContain('NemesisBBenahead 0 of 2')
        expect(cards[1].textContent).toContain('Easiest rivalCCatahead 2 of 2')
        const rows = within(panel()).getAllByRole('link').slice(2)
        expect(rows.map(r => r.getAttribute('aria-label'))).toEqual([
            'Ben: ahead in 0 of 2 games, behind in 1, tied in 1', 'Cat: ahead in 2 of 2 games, behind in 0, tied in 0'])
        expect(rows[0].textContent).toContain('0–1 · 1 tied')
        expect(rows.map(r => r.getAttribute('href'))).toEqual(['/players/2', '/players/3'])
    })

    test('Records: best and worst game, longest win streak and exact run, medals and the playing style over all games', async () => {
        renderAt('/players/1')
        await screen.findByText('Ann', {selector: '.hTitle b'})
        openTab('Records')
        expect(within(panel()).getByRole('link', {name: /Best game: 34 points/}).getAttribute('href')).toBe('/history/2')
        expect(within(panel()).getByRole('link', {name: /Worst game: 16 points/}).getAttribute('href')).toBe('/history/3')
        expect(within(panel()).getByText('Longest win streak').parentElement!.textContent).toContain('2 games')
        expect(within(panel()).getByText('Longest exact run').parentElement!.textContent).toContain('3 rounds')
        const medals = within(panel()).getByRole('region', {name: 'Medals'})
        expect(within(medals).getAllByRole('button', {name: /, (Locked|Bronze|Silver|Gold)/})).toHaveLength(9) // Ann's own cabinet, no picker
        expect(within(medals).queryByRole('group', {name: 'Choose a player'})).toBeNull()
        expect(within(panel()).getByRole('heading', {name: 'Playing style'})).toBeTruthy()
        // the radar reads the pooled measures of Ann: 63% on target
        expect(within(panel()).getByRole('img', {name: /On target: 63%/})).toBeTruthy()
    })

    test('the tabs work from the keyboard: arrows move between them and the chosen one is the only tab stop', async () => {
        renderAt('/players/1')
        await screen.findByText('Ann', {selector: '.hTitle b'})
        const form = screen.getByRole('tab', {name: 'Form'})
        fireEvent.keyDown(form, {key: 'ArrowRight'})
        expect(screen.getByRole('tab', {name: 'Calls', selected: true}).getAttribute('tabindex')).toBe('0')
        expect(form.getAttribute('tabindex')).toBe('-1')
        fireEvent.keyDown(screen.getByRole('tab', {name: 'Calls'}), {key: 'End'})
        expect(screen.getByRole('tab', {name: 'Records', selected: true})).toBeTruthy()
        fireEvent.keyDown(screen.getByRole('tab', {name: 'Records'}), {key: 'ArrowRight'})
        expect(screen.getByRole('tab', {name: 'Form', selected: true})).toBeTruthy()
        expect(panel().getAttribute('aria-labelledby')).toBe('ctab-form')
    })

    test('a player with no finished game has empty totals and a message, and can still be managed', async () => {
        mockGames.mockResolvedValue([G4])
        mockSummary.mockResolvedValue(summary(1, 'Ann', {finishedGames: 0, wins: 0}))
        renderAt('/players/1')
        expect(await screen.findByText('No finished games yet')).toBeTruthy()
        expect(tile('Games')).toBe('0')
        expect(tile('Win rate')).toBe('–')
        expect(screen.queryByRole('tab')).toBeNull()
        expect(screen.getByRole('button', {name: 'Delete player'})).toBeTruthy()
    })

    test('an unknown player says so', async () => {
        mockSummary.mockRejectedValue({response: {status: 404}})
        renderAt('/players/77')
        expect(await screen.findByText('No such player')).toBeTruthy()
        renderAt('/players/abc')
        expect((await screen.findAllByText('No such player')).length).toBeGreaterThan(0)
    })

    test('an anonymised player has no Anonymise button, and the name is shown as "Former player"', async () => {
        mockSummary.mockResolvedValue(summary(1, 'Former player 1', {anonymised: true}))
        renderAt('/players/1')
        expect(await screen.findByText('Name removed, games kept')).toBeTruthy()
        expect(screen.getAllByText('Former player 1').length).toBeGreaterThan(0)
        expect(screen.queryByRole('button', {name: 'Anonymise'})).toBeNull()
    })

    test('the page offers Anonymise and Delete, as the old player page did', async () => {
        renderAt('/players/1')
        await screen.findByText('Ann', {selector: '.hTitle b'})
        expect(screen.getByRole('button', {name: /Anonymise/})).toBeTruthy()
        expect(screen.getByRole('button', {name: /Delete/})).toBeTruthy()
    })

    test('the server being down can be retried', async () => {
        mockGames.mockRejectedValueOnce(new Error('down'))
        jest.spyOn(console, 'log').mockImplementation(() => undefined)
        renderAt('/players/1')
        fireEvent.click(await screen.findByRole('button', {name: 'Try again'}))
        await waitFor(() => expect(screen.getByText('Ann', {selector: '.hTitle b'})).toBeTruthy())
    })
})
