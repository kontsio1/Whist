import {ChakraProvider} from "@chakra-ui/react";
import {fireEvent, render, screen, within} from "@testing-library/react";
import {useState} from "react";
import {buildRounds} from "../../Utils/gameStats";
import {PlayersTab} from "./PlayersTab";

// Ann plays the known game of playingStyle.test.ts (worked out by hand there); Ben called exactly what he won.
// With two players Boldness is called x 2 / (2 x 48) = called / 48.
const CARDS = [1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2]
const ANN = [[1, 1], [0, 0], [2, 1], [2, 2], [2, 3], [2, 2], [3, 2], [2, 2], [3, 1], [1, 1], [1, 2], [1, 1]]
const BEN = ANN.map(([, won]) => [won, won])
const dealer = CARDS.map((cards, i) => ({roundno: i + 1, cards}))
const build = (pairs: number[][]) => buildRounds('player1', pairs.map(([c], i) => ({roundno: i + 1, player1: c})),
    pairs.map(([, w], i) => ({roundno: i + 1, player1: w})), dealer)

const Tab = ({rounds, names = ['Ann', 'Ben']}: { rounds: ReturnType<typeof build>[], names?: string[] }) => {
    const [selected, setSelected] = useState(0)
    return <ChakraProvider><PlayersTab names={names} playerRounds={rounds} selected={selected} onSelect={setSelected}/></ChakraProvider>
}

const block = (name: RegExp) => screen.getByRole('heading', {name}).closest('.ps-measure') as HTMLElement
const picker = () => within(screen.getByRole('group', {name: 'Choose a player'}))
const vs = () => within(screen.getByRole('group', {name: 'Compare with'}))

test('a known game: all five measures for the player and for the table, Table is the default rival', () => {
    render(<Tab rounds={[build(ANN), build(BEN)]}/>)
    expect(vs().getByRole('button', {pressed: true}).textContent).toContain('Table')
    const pressed = (o: string) => block(new RegExp(o)).textContent
    // Ann / table: 58 / 79; 42 / 40 (Ann called 20 of 48, Ben 18); 43 / 71; 100 / 100; 50 / 75
    expect(pressed('On target')).toMatch(/Table \+21/)
    expect(within(block(/On target/)).getByRole('img', {name: 'Ann: 58%'})).toBeTruthy()
    expect(within(block(/On target/)).getByRole('img', {name: 'Table: 79%'})).toBeTruthy()
    expect(pressed('Boldness')).toMatch(/Ann \+2/)
    expect(within(block(/Boldness/)).getByRole('img', {name: 'Ann: 42%'})).toBeTruthy()
    expect(within(block(/Boldness/)).getByRole('img', {name: 'Table: 40%'})).toBeTruthy()
    expect(pressed('Big calls')).toMatch(/Table \+28/)
    expect(within(block(/Big calls/)).getByRole('img', {name: 'Ann: 43%'})).toBeTruthy()
    expect(within(block(/Big calls/)).getByRole('img', {name: 'Table: 71%'})).toBeTruthy()
    expect(pressed('Bounce back')).toMatch(/Level/) // only Ann has been after a miss, so the table is Ann
    expect(within(block(/Bounce back/)).getByRole('img', {name: 'Ann: 100%'})).toBeTruthy()
    expect(pressed('Closeness')).toMatch(/Table \+25/)
    expect(within(block(/Closeness/)).getByRole('img', {name: 'Ann: 50%'})).toBeTruthy()
    expect(within(block(/Closeness/)).getByRole('img', {name: 'Table: 75%'})).toBeTruthy()
})

test('each measure shows its explanation, and the radar has a text alternative with every value', () => {
    render(<Tab rounds={[build(ANN), build(BEN)]}/>)
    expect(screen.getByText('How often you won exactly what you called.')).toBeTruthy()
    expect(screen.getByText('After a missed call, how often you make the very next one.')).toBeTruthy()
    const radar = screen.getByRole('img', {name: /^Playing style of Ann against Table\./})
    expect(radar.getAttribute('aria-label')).toContain('On target: 58% against 79%')
    expect(radar.getAttribute('aria-label')).toContain('Closeness: 50% against 75%')
})

test('the picker changes the player and the vs row changes the rival; the chosen player leaves the vs row', () => {
    render(<Tab rounds={[build(ANN), build(BEN)]}/>)
    expect(picker().getByRole('button', {name: /Ann/}).getAttribute('aria-pressed')).toBe('true')
    expect(vs().queryByRole('button', {name: /Ann/})).toBeNull()
    fireEvent.click(vs().getByRole('button', {name: /Ben/}))
    expect(vs().getByRole('button', {name: /Ben/}).getAttribute('aria-pressed')).toBe('true')
    expect(block(/On target/).textContent).toMatch(/Ben \+42/)
    expect(within(block(/On target/)).getByRole('img', {name: 'Ben: 100%'})).toBeTruthy()
    expect(block(/Big calls/).textContent).toMatch(/Ben \+57/)
    expect(block(/Closeness/).textContent).toMatch(/Ben \+50/)
    // the player being compared against is then picked as the player: the rival falls back to the table
    fireEvent.click(picker().getByRole('button', {name: /Ben/}))
    expect(picker().getByRole('button', {name: /Ben/}).getAttribute('aria-pressed')).toBe('true')
    expect(vs().getByRole('button', {name: /Table/}).getAttribute('aria-pressed')).toBe('true')
    expect(vs().queryByRole('button', {name: /Ben/})).toBeNull()
    expect(vs().getByRole('button', {name: /Ann/})).toBeTruthy()
})

test('a player who made every call shows On target 100, and an empty measure is a dash, not a number', () => {
    render(<Tab rounds={[build(ANN), build(BEN)]}/>)
    fireEvent.click(picker().getByRole('button', {name: /Ben/}))
    expect(within(block(/On target/)).getByRole('img', {name: 'Ben: 100%'})).toBeTruthy()
    // Ben never missed: no Bounce back. The list, the bar and the radar all say so.
    const bounce = within(block(/Bounce back/))
    expect(bounce.getByRole('img', {name: 'Ben: not enough rounds yet'}).textContent).toBe('\u2013')
    expect(block(/Bounce back/).querySelector('.ps-lead')?.textContent).toBe('\u2013') // no lead to give
    expect(bounce.getByRole('img', {name: 'Table: 100%'})).toBeTruthy()
    expect(screen.getByRole('img', {name: /Bounce back: not enough rounds yet against 100%/})).toBeTruthy()
})

test('no calls of 2 or more: the dash, and the radar axis at the centre', () => {
    const calm = build([[0, 0], [1, 1], [1, 1]])
    const {container} = render(<Tab rounds={[calm, build(ANN)]}/>)
    expect(within(block(/Big calls/)).getByRole('img', {name: 'Ann: not enough rounds yet'}).textContent).toBe('\u2013')
    // the player's shape is the second polygon of the radar: the Big calls axis (third) is at the centre (150,100)
    const shape = container.querySelectorAll('polygon.ps-shape')[1].getAttribute('points')!.split(' ')
    expect(shape[2]).toBe('150,100')
})
