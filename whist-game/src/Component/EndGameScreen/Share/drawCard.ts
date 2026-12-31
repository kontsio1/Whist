import {locale} from "../../../i18n";
import {joinNames, ordinal, Standing} from "../winnerResult";
import {SHARE_COPY as C} from "./shareCopy";
import {awardLines, headline, ShareModel, subline} from "./shareModel";

// The two share cards, drawn on a canvas in the browser (nothing is sent anywhere). Ported from the approved
// mockup (Designs/Whist - Share results.html). They look the same in light and dark.

export const CARD_W = 1080, CARD_H = 1350
export type CardKind = 'podium' | 'highlights'

const HEAD = '"Lucida Console","Courier New",monospace' // both have Greek letters; the system monospace is the fallback
const UI = 'system-ui,"Segoe UI",Roboto,sans-serif'
const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'
const TEAL = '#046865', MINT = '#97d8c4', LAV = '#dcccff', INK = '#100b00', CREAM = '#fffdf8', RED = '#c2255c', GOLD = '#f6c453'
const SPADE = 'M0-30C6-18 28-8 28 8c0 14-17 19-25 8 1 7 4 11 8 14H-11c4-3 7-7 8-14-8 11-25 6-25-8C-28-8-6-18 0-30Z'

// ---- layout (pure, so the fit for 2 to 6 players can be tested) ----

export interface Step {standing: Standing, x: number, w: number, h: number, fill: string}
export interface PodiumLayout {steps: Step[], others: {standing: Standing, y: number}[], baseline: number}

const STEP_W = 300, BASE = 1040
const HEIGHT: Record<number, number> = {1: 340, 2: 240, 3: 180}
const FILL: Record<number, string> = {1: GOLD, 2: LAV, 3: MINT}
export const ROW_Y = 1104, ROW_GAP = 64

export const podiumLayout = (m: ShareModel): PodiumLayout => {
    const podium = m.standings.slice(0, 3)
    // second place on the left, first in the middle, third on the right; players level for first stand side by side
    const levelAtTop = podium.length > 1 && podium[1].place === 1
    const arranged = levelAtTop ? podium : podium.length === 3 ? [podium[1], podium[0], podium[2]] : podium.length === 2 ? [podium[1], podium[0]] : podium
    const left = (CARD_W - arranged.length * STEP_W) / 2
    return {
        baseline: BASE,
        steps: arranged.map((standing, i) => ({
            standing, x: left + i * STEP_W, w: STEP_W, h: HEIGHT[Math.min(standing.place, 3)], fill: FILL[Math.min(standing.place, 3)],
        })),
        others: m.standings.slice(3).map((standing, i) => ({standing, y: ROW_Y + i * ROW_GAP})),
    }
}

// ---- drawing helpers ----

type Ctx = CanvasRenderingContext2D
const font = (weight: number, size: number, family: string) => `${weight} ${size}px ${family}`

/** The text shrunk to fit `maxW` (down to 55% of the size) and then cut with an ellipsis, so it never overflows. */
export const fitText = (c: Ctx, text: string, maxW: number, size: number, family: string, weight: number): {text: string, size: number} => {
    let s = size
    c.font = font(weight, s, family)
    while (c.measureText(text).width > maxW && s > size * 0.55) { s -= 2; c.font = font(weight, s, family) }
    if (c.measureText(text).width <= maxW) return {text, size: s}
    const chars = Array.from(text)
    while (chars.length > 1 && c.measureText(chars.join('') + '\u2026').width > maxW) chars.pop()
    return {text: chars.join('') + '\u2026', size: s}
}

/** roundRect where the browser has it; Safari before 16 and old Android WebViews do not, so build the path by hand. */
export const roundedRect = (c: Ctx, x: number, y: number, w: number, h: number, r: number | number[]) => {
    if (typeof c.roundRect === 'function') return c.roundRect(x, y, w, h, r)
    const [tl, tr, br, bl] = Array.isArray(r) ? [r[0], r[1], r[2] ?? r[0], r[3] ?? r[1]] : [r, r, r, r]
    c.moveTo(x + tl, y)
    c.lineTo(x + w - tr, y); c.arcTo(x + w, y, x + w, y + tr, tr)
    c.lineTo(x + w, y + h - br); c.arcTo(x + w, y + h, x + w - br, y + h, br)
    c.lineTo(x + bl, y + h); c.arcTo(x, y + h, x, y + h - bl, bl)
    c.lineTo(x, y + tl); c.arcTo(x, y, x + tl, y, tl)
    c.closePath()
}

/** The headline with a long name cut (not the verb after it), so "Ann wins!" never loses its "wins!". */
export const headlineFitting = (c: Ctx, m: ShareModel, maxW: number, size: number): string => {
    if (m.draw) return headline(m)
    const make = (name: string) => m.tied ? C.winPlural(name) : C.wins(name)
    const chars = Array.from(m.tied ? joinNames(m.winners.map(w => w.name)) : m.winners[0].name)
    c.font = font(700, size * 0.55, HEAD) // the smallest the card will draw it
    let cut = false
    while (chars.length > 1 && c.measureText(make(chars.join('') + (cut ? '\u2026' : ''))).width > maxW) { chars.pop(); cut = true }
    return make(chars.join('') + (cut ? '\u2026' : ''))
}

const painter = (c: Ctx) => {
    const box = (x: number, y: number, w: number, h: number, r: number | number[], fill: string) => {
        c.fillStyle = fill; c.beginPath(); roundedRect(c, x, y, w, h, r); c.fill()
    }
    const text = (s: string, x: number, y: number, size: number, fill: string, o: {align?: CanvasTextAlign, family?: string, weight?: number, maxW?: number} = {}) => {
        const family = o.family ?? HEAD, weight = o.weight ?? 700
        const fitted = o.maxW ? fitText(c, s, o.maxW, size, family, weight) : {text: s, size}
        c.font = font(weight, fitted.size, family); c.fillStyle = fill; c.textAlign = o.align ?? 'center'; c.textBaseline = 'alphabetic'
        c.fillText(fitted.text, x, y)
    }
    const spade = (x: number, y: number, k: number, fill: string) => {
        c.save(); c.translate(x, y); c.scale(k, k); c.fillStyle = fill; c.fill(new Path2D(SPADE)); c.restore()
    }
    const brand = (fill: string, y: number) => { spade(430, y, 1.1, fill); text(C.brand, 475, y + 20, 56, fill, {align: 'left'}) }
    return {box, text, brand}
}

const drawPodium = (c: Ctx, m: ShareModel) => {
    const {box, text, brand} = painter(c)
    box(0, 0, CARD_W, CARD_H, 0, TEAL)
    brand(MINT, 90)
    const crowns = Math.min(m.winners.length, 3) // one per step shown
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'
    const crownSize = Math.min(110, Math.floor(860 / crowns / 1.2))
    c.font = font(400, crownSize, EMOJI)
    c.fillText('\u{1F451}'.repeat(crowns), 540, 290)
    text(headlineFitting(c, m, 960, 92), 540, 410, 92, '#fff', {maxW: 960})
    text(subline(m), 540, 475, 38, MINT, {family: UI, weight: 400, maxW: 960})
    const {steps, others, baseline} = podiumLayout(m)
    steps.forEach(({standing: s, x, w, h, fill}) => {
        box(x, baseline - h, w, h, [24, 24, 0, 0], fill)
        text(s.name, x + w / 2, baseline - h - 30, 46, '#fff', {maxW: w - 20})
        text(String(s.total), x + w / 2, baseline - h + 90, 72, INK, {maxW: w - 30})
        text(ordinal(s.place), x + w / 2, baseline - h + 145, 36, INK, {family: UI})
    })
    box(90, baseline, 900, 8, 0, '#ffffff55')
    others.forEach(({standing: s, y}) => {
        text(C.row(ordinal(s.place), s.name, s.total), 540, y + 18, 40, '#fff', {maxW: 900})
    })
    text(C.tagline, 540, 1300, 30, MINT, {family: UI, weight: 400})
}

// where each of the four playing cards sits: x, y, tilt in degrees
const SPOTS: [number, number, number][] = [[70, 330, -9], [560, 350, 8], [80, 820, 7], [570, 800, -8]]

const drawHighlights = (c: Ctx, m: ShareModel, date: string) => {
    const {box, text, brand} = painter(c)
    box(0, 0, CARD_W, CARD_H, 0, '#05534f')
    brand(MINT, 90)
    text(C.handPlayed, 540, 250, 54, '#fff', {maxW: 960})
    awardLines(m).forEach((a, i) => {
        const [x, y, rot] = SPOTS[i], col = a.suit === '\u2665' || a.suit === '\u2666' ? RED : INK
        c.save(); c.translate(x + 220, y + 225); c.rotate(rot * Math.PI / 180)
        c.shadowColor = '#0008'; c.shadowBlur = 30; c.shadowOffsetY = 12
        box(-200, -215, 400, 430, 30, CREAM); c.shadowColor = 'transparent'
        text(a.rank, -160, -140, 66, col); text(a.suit, -160, -80, 56, col); text(a.rank, 165, 180, 66, col)
        text(a.label, 0, -30, 38, TEAL, {family: UI, maxW: 300})
        if (a.names) {
            text(a.names, 0, 55, 72, INK, {maxW: 340})
            text(a.value, 0, 120, 40, col, {family: UI, maxW: 340})
        } else {
            text(a.value, 0, 70, 44, '#64748b', {family: UI, maxW: 340})
        }
        c.restore()
    })
    text(C.footer(m.rounds, date), 540, 1310, 32, MINT, {family: UI, weight: 400})
}

/** Draws a card at exactly 1080x1350. Fonts must be ready (see `renderCard`). */
export const drawCard = (kind: CardKind, m: ShareModel, canvas: HTMLCanvasElement, date = today()) => {
    canvas.width = CARD_W; canvas.height = CARD_H
    const c = canvas.getContext('2d')
    if (!c) throw new Error('no canvas')
    ;if (kind === 'podium') drawPodium(c, m)
    else drawHighlights(c, m, date)
}

const today = () => new Date().toLocaleDateString(locale(), {day: 'numeric', month: 'short', year: 'numeric'})

/** Waits for the fonts, then draws. */
export const renderCard = async (kind: CardKind, m: ShareModel, canvas: HTMLCanvasElement) => {
    try {
        await Promise.all([document.fonts?.load(font(700, 40, HEAD)), document.fonts?.load(font(400, 40, UI))])
        await document.fonts?.ready
    } catch { /* an old browser: draw with what it has */ }
    drawCard(kind, m, canvas)
}
