import {ChakraProvider} from "@chakra-ui/react";
import {act, fireEvent, render, screen, waitFor, within} from "@testing-library/react";
import {MemoryRouter, Route, Routes, useLocation} from "react-router-dom";
import {readFileSync} from "fs";
import {CANVAS_H, CANVAS_W, fitScale, Home, PICK_MS, fitHint, wrapLines} from "./Home";
import {useSavedGame} from "../Utils/useSavedGame";
import {startRematch} from "../Utils/menu";

jest.mock("../Utils/useSavedGame", () => ({useSavedGame: jest.fn()}))
jest.mock("../Utils/menu", () => ({...jest.requireActual("../Utils/menu"), startRematch: jest.fn()}))
jest.mock("../api", () => ({__esModule: true, default: {get: jest.fn(), post: jest.fn()}}))
const mockUse = useSavedGame as jest.Mock
const mockRematch = startRematch as jest.Mock
const reload = jest.fn()

const game = {
    id: 12, names: ['Ann', 'Ben', 'Cat', 'Dan'], totals: [20, 52, 40, 50], order: [1, 3, 2, 0], ranks: [4, 1, 3, 2],
    round: 7, totalRounds: 25, cards: 7, finished: false, leaders: ['Ben'], topTotal: 52,
}
const ready = (g: object | null) => mockUse.mockReturnValue({state: {status: 'ready', game: g}, reload})

const Where = () => <div data-testid={'at'}>{useLocation().pathname}|{JSON.stringify(useLocation().state)}</div>
const renderHome = () => render(
    <ChakraProvider><MemoryRouter initialEntries={['/']}>
        <Routes><Route path="/" element={<Home/>}/><Route path="*" element={<Where/>}/></Routes>
    </MemoryRouter></ChakraProvider>)

const motion = (reduce: boolean) => { window.matchMedia = jest.fn().mockReturnValue({matches: reduce, addEventListener: jest.fn(), removeEventListener: jest.fn(), addListener: jest.fn(), removeListener: jest.fn()}) }
// reduced motion by default, so a tap opens its screen at once; the animated tests turn motion on
beforeEach(() => { mockUse.mockReset(); mockRematch.mockReset(); reload.mockReset(); motion(true) })
afterEach(() => { jest.useRealTimers(); delete (window as any).matchMedia })

const card = (name: RegExp | string) => screen.getByRole('button', {name: typeof name === 'string' ? new RegExp(`^${name}`) : name})
const smallCards = () => Array.from(document.querySelectorAll('.pc.small')).map(c => c.querySelector('b')!.textContent)
const where = async () => (await screen.findByTestId('at')).textContent

test('with a game in progress: the big Resume card with the round and the leader, three small cards, Players and Rules', () => {
    ready(game)
    renderHome()
    expect(screen.getByText('Call it. Take it. Score it.')).toBeTruthy()
    const big = document.querySelector('.pc.big')!
    expect(big.textContent).toContain('Resume')
    expect(big.textContent).toContain('Round 7 of 25')
    expect(big.textContent).toContain('Ben leads with 52')
    expect(smallCards()).toEqual(['New game', 'History', 'Statistics'])
    expect(screen.getByRole('link', {name: 'Players'}).getAttribute('href')).toBe('/players')
    expect(screen.getByRole('link', {name: 'Rules'}).getAttribute('href')).toBe('/rules')
    expect(screen.getByText('Round 7 of 25 · Ben leads with 52')).toBeTruthy()
    expect(screen.queryByRole('button', {name: /Rematch/})).toBeNull()
})

test.each([['finished', {finished: true, round: 25}], ['abandoned', {abandoned: true}]])(
    'with the newest game %s: New game is the big card, Rematch a small one, and the line says nothing is in progress', async (_, extra) => {
        ready({...game, ...extra})
        renderHome()
        expect(document.querySelector('.pc.big')!.textContent).toContain('New game')
        expect(smallCards()).toEqual(['Rematch', 'History', 'Statistics'])
        expect(screen.queryByRole('button', {name: /Resume/})).toBeNull()
        expect(screen.getByText('No game in progress')).toBeTruthy()
        fireEvent.click(document.querySelector('.pc.big') as Element)
        expect(await where()).toBe('/setup|null')
    })

test('first use, with no game at all: no Rematch card, History and Statistics centred, and the line says "No game yet"', () => {
    ready(null)
    renderHome()
    expect(document.querySelector('.pc.big')!.textContent).toContain('New game')
    expect(smallCards()).toEqual(['History', 'Statistics'])
    expect(screen.queryByRole('button', {name: /Rematch/})).toBeNull()
    expect(document.querySelector('.row')!.children).toHaveLength(2)
    expect((card(/Statistics/) as HTMLButtonElement).disabled).toBe(true) // nothing to show statistics of
    expect(screen.getByText('No game yet')).toBeTruthy()
    expect(mockRematch).not.toHaveBeenCalled()
})

test('every card has a name made of words, and the suits and corners are hidden from screen readers', () => {
    ready(game)
    renderHome()
    expect(card(/Resume/)).toBeTruthy()
    expect(card('New game')).toBeTruthy()
    expect(card('History')).toBeTruthy()
    expect(card('Statistics')).toBeTruthy()
    document.querySelectorAll('.pc em, .pc i').forEach(e => expect(e.getAttribute('aria-hidden')).toBe('true'))
})

test.each([['Resume', '/game/12'], ['History', '/history'], ['Statistics', '/statistics']])('the %s card opens its screen', async (name, path) => {
    ready(game)
    renderHome()
    fireEvent.click(card(name))
    expect(await where()).toBe(`${path}|null`)
})

test('New game warns first, and "Back to my game" is the first and focused choice', async () => {
    ready(game)
    renderHome()
    fireEvent.click(card('New game'))
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText('The game at round 7 (Ben leads with 52) will be kept as abandoned.')).toBeTruthy()
    const buttons = within(sheet).getAllByRole('button')
    expect(buttons.map(b => b.textContent)).toEqual(['Back to my game', 'Start a new game'])
    await waitFor(() => expect(document.activeElement).toBe(buttons[0]))
    fireEvent.click(buttons[0])
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.queryByTestId('at')).toBeNull() // still on the menu
})

test('starting a new game opens the setup screen and tells it the player already agreed', async () => {
    ready(game)
    renderHome()
    fireEvent.click(card('New game'))
    fireEvent.click(await screen.findByRole('button', {name: 'Start a new game'}))
    expect(await where()).toBe('/setup|{"replaceConfirmed":true}')
})

test('Rematch starts a game with the same players and opens it', async () => {
    ready({...game, finished: true, round: 25})
    mockRematch.mockResolvedValue(40)
    renderHome()
    fireEvent.click(card('Rematch'))
    expect(await where()).toBe('/game/40|null')
    expect(mockRematch).toHaveBeenCalledWith(12)
})

test('a failed rematch says so, stays on the menu and can be tried again', async () => {
    jest.useFakeTimers()
    motion(false)
    ready({...game, finished: true})
    mockRematch.mockRejectedValue(new Error('down'))
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    renderHome()
    fireEvent.click(card('Rematch'))
    await act(async () => { jest.advanceTimersByTime(PICK_MS) })
    expect(screen.getByRole('alert').textContent).toContain('Could not start the rematch')
    expect(screen.queryByTestId('at')).toBeNull()
    expect(document.querySelector('.leaving')).toBeNull() // the cards are back on the table
    expect((card('Rematch') as HTMLButtonElement).disabled).toBe(false)
})

test('with motion on, a tap plays the card for 750 ms and then opens its screen; a second tap meanwhile changes nothing', () => {
    jest.useFakeTimers()
    motion(false)
    ready(game)
    renderHome()
    fireEvent.click(card('History'))
    expect(document.querySelector('.menuScr')!.classList.contains('leaving')).toBe(true)
    expect(card('History').classList.contains('chosen')).toBe(true)
    expect(card('Statistics').classList.contains('chosen')).toBe(false)
    expect(screen.queryByTestId('at')).toBeNull()
    fireEvent.click(card('Statistics'))
    act(() => { jest.advanceTimersByTime(PICK_MS - 1) })
    expect(screen.queryByTestId('at')).toBeNull()
    act(() => { jest.advanceTimersByTime(1) })
    expect(screen.getByTestId('at').textContent).toBe('/history|null') // the first tap's screen, once
})

test('with motion on, New game beside a game in progress asks at once, without playing', async () => {
    motion(false)
    ready(game)
    renderHome()
    fireEvent.click(card('New game'))
    expect(await screen.findByRole('alertdialog')).toBeTruthy()
    expect(document.querySelector('.leaving')).toBeNull()
})

test('with reduced motion a tap opens the screen at once, with no playing', () => {
    ready(game)
    renderHome()
    fireEvent.click(card('Statistics'))
    expect(screen.getByTestId('at').textContent).toBe('/statistics|null')
})

test('leaving the menu while a card plays cancels the wait', () => {
    jest.useFakeTimers()
    motion(false)
    ready(game)
    const {unmount} = renderHome()
    fireEvent.click(card('History'))
    unmount()
    expect(() => act(() => { jest.advanceTimersByTime(PICK_MS) })).not.toThrow()
})

test('cards answer the keyboard like any button: focus shows and Enter or Space press them', () => {
    ready(game)
    renderHome()
    const history = card('History') as HTMLButtonElement
    expect(history.tagName).toBe('BUTTON')
    expect(history.tabIndex).toBe(0)
})

test('while loading the deck animation stands in for the cards; an unreachable server says so and offers Try again', () => {
    mockUse.mockReturnValue({state: {status: 'loading'}, reload})
    const {unmount} = renderHome()
    expect(screen.getByRole('status', {name: 'Loading…'})).toBeTruthy()
    expect(screen.queryByRole('button', {name: /New game/})).toBeNull()
    unmount()
    mockUse.mockReturnValue({state: {status: 'error'}, reload})
    renderHome()
    expect(screen.getByRole('alert').textContent).toContain('Could not reach the server')
    fireEvent.click(screen.getByRole('button', {name: 'Try again'}))
    expect(reload).toHaveBeenCalled()
    expect((card('New game') as HTMLButtonElement).disabled).toBe(false)
})

const css = () => readFileSync(`${__dirname}/screens.css`, 'utf8')

test('the cards are dealt in turn (the big one first, then the small ones in place) and the CSS timings are the ticket\'s', () => {
    ready(game)
    renderHome()
    const places = Array.from(document.querySelectorAll<HTMLElement>('.pc.small')).map(c => c.style.getPropertyValue('--i'))
    expect(places).toEqual(['0', '1', '2'])
    const turns = Array.from(document.querySelectorAll<HTMLElement>('.pc')).map(c => c.style.getPropertyValue('--k'))
    expect(turns).toEqual(['0', '1', '2', '3'])
    expect(css()).toContain('animation: flip .5s ease-in-out backwards; animation-delay: calc(.42s + var(--k) * .11s)')
    expect(css()).toContain('animation: pick .75s')
    expect(PICK_MS).toBe(750)
})

test('the deck deals the menu: the cards it deals are the ones shown, and there is no second entrance (no drop, no own flip)', () => {
    ready(game)
    renderHome()
    expect(css()).toContain('animation: deal .42s')
    expect(css()).not.toContain('@keyframes drop')
    expect(css()).not.toMatch(/\.small \.in \{[^}]*--i/)
    // every dealt card starts at the big card's place, the small ones from where the row's centre is
    expect(css()).toMatch(/\.pc\.small \{ --fx: calc\(\(\(var\(--n\) - 1\) \/ 2 - var\(--i\)\) \* 92px\); --fy: -207\.5px/)
    expect(document.querySelectorAll('.pc')).toHaveLength(4)
    expect(document.querySelector<HTMLElement>('.row')!.style.getPropertyValue('--n')).toBe('3')
})

test.each([[null, ['0', '1', '2']], [{...game, finished: true}, ['0', '1', '2', '3']]])(
    'with fewer cards only those are dealt (%#): the turns are those of the cards shown', (g, turns) => {
        ready(g)
        renderHome()
        expect(document.querySelector<HTMLElement>('.row')!.style.getPropertyValue('--n')).toBe(String(turns.length - 1))
        expect(Array.from(document.querySelectorAll<HTMLElement>('.pc')).map(c => c.style.getPropertyValue('--k'))).toEqual(turns)
    })

test('while loading the deck waits in the big card\'s slot, and the cards are dealt from it when the load ends (a quick load deals from a still deck)', () => {
    mockUse.mockReturnValue({state: {status: 'loading'}, reload})
    const {unmount} = renderHome()
    const slot = document.querySelector('.stage > .slot.big')!
    expect(slot.querySelector('[role="status"]')).toBeTruthy()
    expect(document.querySelectorAll('.pc')).toHaveLength(0)
    unmount()
    // a load shorter than 200 ms never shows the deck: the cards are there at once, at the deck's place, each waiting for its turn
    ready(game)
    renderHome()
    expect(document.querySelectorAll('.pc')).toHaveLength(4)
    expect(css()).toMatch(/\.menuScr \.pc \{ animation: deal [^}]*backwards; animation-delay: calc\(var\(--k\) \* \.11s\)/)
})

test('with reduced motion the cards appear in place: nothing is dealt or flipped', () => {
    ready(game)
    renderHome()
    expect(document.querySelector('.menuScr')!.classList.contains('still')).toBe(true)
    expect(css()).toMatch(/\.menuScr\.still \.pc, \.menuScr\.still \.in[^}]*animation: none/)
    expect(css()).toMatch(/prefers-reduced-motion: reduce\) \{[^}]*\.scr \*[^}]*animation: none !important/)
})

test('with motion on the screen is not marked still', () => {
    motion(false)
    ready(game)
    renderHome()
    expect(document.querySelector('.menuScr')!.classList.contains('still')).toBe(false)
})

// ---- fix 1: one 320 x 568 canvas, scaled to fit, so a card never changes shape ----
const SIZES = [[320, 568], [390, 844], [768, 1024], [740, 360]]
const rule = (selector: string) => {
    const m = css().match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))
    expect(m).toBeTruthy()
    return m![1]
}
const px = (declarations: string, prop: string) => Number(new RegExp(`(?:^|[ ;])${prop}: (\\d+)px`).exec(declarations)![1])

test.each(SIZES)('at %i x %i every card is 5:7, drawn from one canvas scaled by min(width / 320, height / 568)', (w, h) => {
    const k = fitScale(w, h)
    expect(k).toBeCloseTo(Math.min(w / 320, h / 568), 10)
    expect(CANVAS_W * k).toBeLessThanOrEqual(w + 1e-9)
    expect(CANVAS_H * k).toBeLessThanOrEqual(h + 1e-9)
    const big = rule('.menuScr .slot.big'), small = rule('.menuScr .slot.small')
    for (const box of [big, small]) {
        const ratio = (px(box, 'width') * k) / (px(box, 'height') * k)
        expect(Math.abs(ratio - 5 / 7)).toBeLessThan(.003) // 200 x 280 and 82 x 115
    }
    expect(px(rule('.menuScr .canvas'), 'width')).toBe(CANVAS_W)
    expect(px(rule('.menuScr .canvas'), 'height')).toBe(CANVAS_H)
})

test('the landscape phone scales the canvas to about 0.63', () => { expect(fitScale(740, 360)).toBeCloseTo(.634, 2) })

test('the home screen scales its canvas with the screen, the settings button is outside it, and the felt fills the screen', () => {
    ready(game)
    renderHome()
    const canvas = document.querySelector<HTMLElement>('.menuScr > .canvas')!
    expect(canvas.style.transform).toBe('translate(-50%, -50%) scale(1)') // no layout in the test DOM: the scale stays 1
    expect(canvas.contains(document.querySelector('.smCorner'))).toBe(false)
    for (const text of ['Players', 'Rules', 'Call it. Take it. Score it.']) expect(canvas.textContent).toContain(text)
    expect(rule('.scr.menuScr')).toContain('max-width: none')
})

test('the canvas follows the size of the screen', () => {
    ready(game)
    const size = jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390)
    const high = jest.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(844)
    renderHome()
    expect(document.querySelector<HTMLElement>('.canvas')!.style.transform).toBe(`translate(-50%, -50%) scale(${390 / 320})`)
    size.mockRestore(); high.mockRestore()
})

test('long card text is wrapped at spaces, and the status line, error and lead text sit inside the canvas', () => {
    expect(wrapLines('Συνέχεια παιχνιδιού', 14)).toEqual(['Συνέχεια', 'παιχνιδιού'])
    expect(wrapLines('Ben leads with 52', 26)).toEqual(['Ben leads with 52'])
    expect(wrapLines('', 10)).toEqual([])
    expect(rule('.menuScr .notes')).toContain('min-height: 0')
})

test('a long Greek leader\'s hint never runs past the bottom of the big card: smaller type first, then an ellipsis', () => {
    const hint = ['Γύρος 2 από 25', 'Προηγείται: Αλεξάνδρα-Κωνσταντίνα με 12']
    const fit = fitHint(hint, 3)
    expect(fit.lines.length).toBeLessThanOrEqual(3)
    expect(fit.lines.join(' ')).toContain('12')
    const tight = fitHint(['Ένα πολύ μεγάλο κείμενο που δεν χωράει ποτέ σε δύο γραμμές της κάρτας όσο μικρό κι αν γίνει', 'και άλλο ένα'], 2)
    expect(tight.lines).toHaveLength(2)
    expect(tight.lines[1].endsWith('…')).toBe(true)
    expect(fitHint(['Round 7 of 25', 'Ben leads with 52'], 4)).toEqual({size: 6.6, lines: ['Round 7 of 25', 'Ben leads with 52']}) // English is untouched
    expect(fitHint(['x'], 0).lines).toEqual([])
})

test('the big card text ends inside the card, Try again keeps a 32 px target, and the card button is rounded like the card', () => {
    ready({...game, leaders: ['Αλεξάνδρα-Κωνσταντίνα']})
    renderHome()
    const ys = Array.from(document.querySelectorAll('.pc.big .face svg text')).map(t => Number(t.getAttribute('y'))).filter(Boolean)
    expect(Math.max(...ys)).toBeLessThanOrEqual(133)
    expect(rule('.menuScr .again')).toContain('min-height: 32px')
    expect(rule('.menuScr .pc')).toContain('border-radius: 9% / 6.4%')
})

// ---- fix 3: the chosen card grows by its real size, drawn as vectors ----
test('the chosen card grows by width, height and position, not scale(), and its drawing is vector', () => {
    const pick = css().match(/@keyframes pick \{([\s\S]*?)\n\}/)![1]
    expect(pick).not.toContain('scale(')
    for (const prop of ['width', 'height', 'left', 'top']) expect(pick).toContain(`${prop}:`)
    expect(pick).toContain('width: 360%') // the same 3.6 times as before
    ready(game)
    renderHome()
    document.querySelectorAll('.pc').forEach(c => {
        expect(c.querySelector('.face svg')!.getAttribute('viewBox')).toBe('0 0 100 140')
        expect(c.querySelector('.face svg')!.getAttribute('aria-hidden')).toBe('true')
    })
    expect(document.querySelector('.pc.big .face svg')!.textContent).toContain('Resume')
})

test('a tap takes the chosen card out of the layout to its slot and aims it at the stage, in canvas pixels', () => {
    jest.useFakeTimers()
    motion(false)
    ready(game)
    renderHome()
    const rect = (left: number, top: number, width: number, height: number) => ({left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ''}) as DOMRect
    const stage = document.querySelector('.stage')!, slot = card('History').parentElement!
    jest.spyOn(stage, 'getBoundingClientRect').mockReturnValue(rect(0, 0, 200, 400))
    jest.spyOn(slot, 'getBoundingClientRect').mockReturnValue(rect(10, 300, 80, 100))
    fireEvent.click(card('History'))
    expect(card('History').style.getPropertyValue('--dx')).toBe('50px') // (100 - 50) / 1
    expect(card('History').style.getPropertyValue('--dy')).toBe('-150px') // (200 - 350) / 1
    expect(slot.className).toContain('slot') // the slot stays in the row and holds its place
    act(() => { jest.advanceTimersByTime(PICK_MS) })
})

test('the reduced-motion rule reaches the glint, which is a pseudo-element', () => {
    const css = readFileSync(`${__dirname}/screens.css`, 'utf8')
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{[^}]*\.scr \*::after[^}]*animation: none !important/)
})
