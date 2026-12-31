import {GameData} from "../../Autoplay/autoplayFlow";
import {CARD_H, CARD_W, podiumLayout, roundedRect, ROW_GAP, ROW_Y} from "./drawCard";
import {shareModel} from "./shareModel";

const game = (totals: number[]): GameData => ({
    gameId: 1, playerIds: totals.map((_, i) => i), playerNames: totals.map((_, i) => `P${i + 1}`),
    dealers: [{roundno: 1, cards: 1, dealerplayer: '1'}], calls: [],
    tricks: [{roundno: 1, ...Object.fromEntries(totals.map((_, i) => [`player${i + 1}`, 1]))}],
    scores: [{roundno: 1, ...Object.fromEntries(totals.map((t, i) => [`player${i + 1}`, t]))}],
} as unknown as GameData)

it.each([[2, [10, 4]], [3, [10, 8, 4]], [4, [10, 8, 6, 4]], [5, [10, 8, 6, 4, 2]], [6, [10, 8, 6, 4, 2, 0]]])(
    'lays out %i players inside the card with the steps and rows clear of the footer', (_n, totals) => {
        const layout = podiumLayout(shareModel(game(totals)))
        expect(layout.steps).toHaveLength(Math.min(totals.length, 3))
        layout.steps.forEach(s => { expect(s.x).toBeGreaterThanOrEqual(0); expect(s.x + s.w).toBeLessThanOrEqual(CARD_W) })
        expect(layout.others).toHaveLength(Math.max(totals.length - 3, 0))
        layout.others.forEach(o => expect(o.y + 18).toBeLessThanOrEqual(1250)) // the tagline sits at 1300
        expect(ROW_Y + 2 * ROW_GAP + 18).toBeLessThan(CARD_H)
    })

it('puts second place left, first in the middle, and level leaders side by side', () => {
    expect(podiumLayout(shareModel(game([10, 8, 4]))).steps.map(s => s.standing.name)).toEqual(['P2', 'P1', 'P3'])
    const tie = podiumLayout(shareModel(game([10, 10, 4]))).steps
    expect(tie.map(s => [s.standing.name, s.h])).toEqual([['P1', 340], ['P2', 340], ['P3', 180]])
    expect(podiumLayout(shareModel(game([4, 10]))).steps.map(s => s.standing.name)).toEqual(['P1', 'P2'])
})

it('builds a rounded rectangle by hand where the canvas has no roundRect (Safari before 16)', () => {
    const calls: string[] = []
    const c = new Proxy({}, {get: (_, name: string) => name === 'roundRect' ? undefined : (...a: number[]) => calls.push(`${name}:${a.join(',')}`)})
    roundedRect(c as unknown as CanvasRenderingContext2D, 10, 20, 100, 50, [24, 24, 0, 0])
    expect(calls.filter(x => x.startsWith('arcTo'))).toHaveLength(4)
    expect(calls[0]).toBe('moveTo:34,20')
    expect(calls[calls.length - 1]).toBe('closePath:')
})
