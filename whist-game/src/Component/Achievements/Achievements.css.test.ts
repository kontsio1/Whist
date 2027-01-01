import fs from "fs";
import path from "path";
import {LEAVE_MS, SHOW_MS} from "./AchievementLayer";

// The card's timings live in the stylesheet (the design's numbers) and the hold time in code: keep them together.
const css = fs.readFileSync(path.join(__dirname, 'Achievements.css'), 'utf8')
const rule = (selector: string) => css.split('\n').find((l) => l.startsWith(selector + ' {')) ?? ''

test('the card follows the mockup: veil 250 ms, flight 550 ms, flip 700 ms after 600 ms, confetti 1.1 s after 1.3 s', () => {
    expect(rule('.achVeil')).toContain('achFade .25s')
    expect(rule('.achCard')).toContain('achFly .55s')
    expect(rule('.achFlip')).toContain('achTurn .7s .6s')
    expect(rule('.achBit')).toContain('achBit 1.1s 1.3s')
    expect(css).toContain('rotate(70deg)')
})

test('the leaving animation lasts as long as the code waits for it, and the card is held for 4 seconds', () => {
    expect(SHOW_MS).toBe(4000)
    const out = rule('.achLayer.out .achCard')
    expect(out).toContain(`achOut ${LEAVE_MS / 1000 - 0}s`.replace('0.38', '.38'))
    expect(rule('.achLayer.out .achVeil')).toContain('.38s')
})
