/** The loading animation as a pure function of time: where every card of the deck is at a moment of the 3.4s loop.
 *  A port of the approved mockup (Whist - Loading animation: "Spin, then reveal"); the times are fractions of the loop. */

export const CARDS = 18
export const LOOP_MS = 3400
export const SUITS = ['♠', '♥', '♣', '♦']

export interface CardFrame {
    x: number, y: number, rotate: number, lift: number, scaleX: number, z: number
    /** the suit shown on the face-up top card, or null while the card shows its back */
    suit: string | null
    red: boolean
}

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const ease = (x: number) => x < .5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2
const span = (t: number, a: number, b: number) => ease(clamp((t - a) / (b - a)))
const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k)
const hump = (k: number) => Math.sin(k * Math.PI)

const ANGLE = 17, NEAR = 14, APART = 54, JUMP = 12, HALF = CARDS / 2

/** `t` is the position in the loop (0 to 1), `loop` the number of loops done so far (it picks the suit). */
export const deckFrames = (t: number, loop: number): CardFrame[] => Array.from({length: CARDS}, (_, i) => {
    const right = i >= HALF, j = right ? i - HALF : i, f = 2 * j + (right ? 1 : 0), s = right ? 1 : -1
    let p = [0, -i * 1.3, 0, 0] // x, y, rotation, lift
    const cut = span(t, .04, .18)
    p = mix(p, [s * APART, -j * 1.3, 0, 0], cut)
    if (right) p[3] = hump(cut) * 38
    p = mix(p, [s * (APART - 11), -j * 1.3, -s * ANGLE, 0], span(t, .18, .28))
    const d = span(t, .3 + f * .42 / (CARDS + 3), .3 + (f + 4) * .42 / (CARDS + 3))
    p = mix(p, [s * NEAR + (f % 3 - 1), -f * 1.3, -s * ANGLE * .45, 0], d)
    p[3] += hump(d) * JUMP
    p = mix(p, [0, -f * 1.3, 0, 0], span(t, .74, .8))
    const turn = span(t, .77, .87)
    p[2] += 360 * turn
    p[3] += hump(turn) * 30
    let scaleX = 1, suit: string | null = null
    if (f === CARDS - 1) {
        const k = span(t, .87, .91) - span(t, .965, 1)
        scaleX = Math.abs(Math.cos(k * Math.PI))
        p[3] += hump(k) * 10 + k * 12
        if (k > .5) suit = SUITS[loop % 4]
    }
    return {x: p[0], y: p[1], rotate: p[2], lift: p[3], scaleX, z: d > .05 ? 100 + f : i, suit, red: suit !== null && loop % 2 === 1}
})
