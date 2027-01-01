import React from "react";
import {act, render, screen} from "@testing-library/react";
import {AchievementLayer, LEAVE_MS, SHOW_MS} from "./AchievementLayer";
import {MedalEvent} from "../../Utils/achievements";

const ev = (medal: MedalEvent['medal'], name = 'Maria', tier: 1 | 2 | 3 = 1): MedalEvent =>
    ({key: `1:${name}:${medal}:${tier}`, gameId: 1, playerId: 1, seat: 0, name, medal, tier, threshold: 5})
let reduced = false
beforeEach(() => {
    jest.useFakeTimers()
    reduced = false
    window.matchMedia = ((query: string) => ({
        matches: reduced, media: query, onchange: null, addListener: jest.fn(), removeListener: jest.fn(),
        addEventListener: jest.fn(), removeEventListener: jest.fn(), dispatchEvent: jest.fn(),
    })) as unknown as typeof window.matchMedia
})
afterEach(() => { jest.useRealTimers() })
const tick = (ms: number) => act(() => { jest.advanceTimersByTime(ms) })
const card = () => screen.queryByTestId('achievement')
const live = () => screen.getByRole('status').textContent

test('a card appears face down first, shows the medal, the player and the rule, and leaves after about four seconds', () => {
    render(<AchievementLayer events={[ev('sharpshooter')]}/>)
    expect(card()).not.toBeNull()
    expect(card()).toHaveTextContent('Sharpshooter')
    expect(card()).toHaveTextContent('Maria')
    expect(card()).toHaveTextContent('Bronze · 5 exact calls in a row')
    expect(card()!.querySelector('.achBack')).not.toBeNull()              // the face-down side that the card turns from
    expect(screen.getAllByTestId('confetti').length).toBeGreaterThan(0)
    tick(SHOW_MS - 1); expect(card()).not.toHaveClass('out')
    tick(1); expect(card()).toHaveClass('out')                            // it starts to leave at 4 s
    tick(LEAVE_MS); expect(card()).toBeNull()
})

test('it takes no taps: the layer is not interactive and holds no focusable element', () => {
    render(<AchievementLayer events={[ev('zen')]}/>)
    expect(card()!.querySelector('button, a, input, [tabindex]')).toBeNull()
    expect(card()).toHaveAttribute('aria-hidden', 'true')
})

test('several at once come one after another, each for its full time', () => {
    render(<AchievementLayer events={[ev('zen', 'Maria'), ev('lionheart', 'Kostas')]}/>)
    expect(card()).toHaveTextContent('Zen master')
    tick(SHOW_MS + LEAVE_MS)
    expect(card()).toHaveTextContent('Lionheart')
    expect(card()).toHaveTextContent('Kostas')
    tick(SHOW_MS + LEAVE_MS - 1); expect(card()).not.toBeNull()
    tick(1); expect(card()).toBeNull()
})

test('a medal that joins while one is showing waits its turn', () => {
    const first = [ev('zen')]
    const {rerender} = render(<AchievementLayer events={first}/>)
    tick(1000)
    rerender(<AchievementLayer events={[...first, ev('soClose', 'Elena')]}/>)
    expect(card()).toHaveTextContent('Zen master')
    tick(SHOW_MS - 1000 + LEAVE_MS)
    expect(card()).toHaveTextContent('So close')
})

test('a correction that undoes the achievement removes its card quietly, showing or waiting', () => {
    const a = ev('zen'), b = ev('lionheart', 'Kostas')
    const {rerender} = render(<AchievementLayer events={[a, b]}/>)
    rerender(<AchievementLayer events={[b]}/>)                           // the showing one is taken back
    expect(card()).toHaveTextContent('Lionheart')
    expect(card()).not.toHaveClass('out')                                 // no leaving animation: it is just gone
    rerender(<AchievementLayer events={[]}/>)
    expect(card()).toBeNull()
    tick(10 * SHOW_MS)
    expect(card()).toBeNull()                                             // a waiting card that was taken back never appears
})

test('a medal taken back and earned again shows again, but a re-render with the same list does not repeat it', () => {
    const a = ev('zen')
    const {rerender} = render(<AchievementLayer events={[a]}/>)
    tick(SHOW_MS + LEAVE_MS)
    expect(card()).toBeNull()
    rerender(<AchievementLayer events={[{...a}]}/>)                      // same key, new array: still earned, not new
    rerender(<AchievementLayer events={[a]}/>)
    expect(card()).toBeNull()
    rerender(<AchievementLayer events={[]}/>)
    rerender(<AchievementLayer events={[a]}/>)
    expect(card()).not.toBeNull()
})

test('StrictMode does not show it twice', () => {
    render(<React.StrictMode><AchievementLayer events={[ev('zen')]}/></React.StrictMode>)
    expect(screen.getAllByTestId('achievement')).toHaveLength(1)
    tick(SHOW_MS + LEAVE_MS)
    expect(card()).toBeNull()
})

test('while the number picker is open the card is not drawn and its time does not run; it comes back when the picker closes', () => {
    const events = [ev('zen')]
    const {rerender} = render(<AchievementLayer events={events} paused/>)
    expect(card()).toBeNull()
    tick(3 * SHOW_MS)
    expect(card()).toBeNull()
    rerender(<AchievementLayer events={events} paused={false}/>)
    expect(card()).not.toBeNull()
    tick(SHOW_MS + LEAVE_MS)
    expect(card()).toBeNull()
})

test('the polite announcement is said once, and only for the card that is showing', () => {
    const {rerender} = render(<AchievementLayer events={[ev('zen', 'Maria', 3)]}/>)
    expect(live()).toBe('Maria earned Gold Zen master: 5 calls of 0 made')
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite')
    rerender(<AchievementLayer events={[ev('zen', 'Maria', 3)]}/>)
    expect(screen.getAllByRole('status')).toHaveLength(1)
    tick(SHOW_MS + LEAVE_MS)
    expect(live()).toBe('')
})

test('reduced motion: a still card for the same time, with no flight, flip or confetti', () => {
    reduced = true
    render(<AchievementLayer events={[ev('zen')]}/>)
    expect(card()).toHaveClass('still')
    expect(screen.queryAllByTestId('confetti')).toHaveLength(0)
    tick(SHOW_MS - 1); expect(card()).not.toBeNull()
    tick(1); expect(card()).toBeNull()                                    // gone at the same moment, without a leaving animation
})

test('the rule reads right for one: "1 call of 4 or more made"', () => {
    render(<AchievementLayer events={[{...ev('lionheart'), threshold: 1}]}/>)
    expect(card()).toHaveTextContent('Bronze · 1 call of 4 or more made')
})

test('the announcement is not repeated, or cleared, when the picker opens and closes during a card', () => {
    const events = [ev('zen', 'Maria', 1)]
    const {rerender} = render(<AchievementLayer events={events}/>)
    const said = live()
    expect(said).toContain('Maria earned')
    rerender(<AchievementLayer events={events} paused/>)
    expect(live()).toBe(said)
    rerender(<AchievementLayer events={events}/>)
    expect(live()).toBe(said)
})

test('onShown is told when a card starts to show', () => {
    const onShown = jest.fn()
    render(<AchievementLayer events={[ev('zen')]} onShown={onShown}/>)
    expect(onShown).toHaveBeenCalledTimes(1)
    expect(onShown.mock.calls[0][0].medal).toBe('zen')
})
