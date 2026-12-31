import {CALL_CARDS, CALLS_BEFORE_DEALER, calls, chartPeak, chartRounds, EXAMPLES, noTrumps, STEPS} from "./rulesText";
import {t, translate} from "../../i18n";
import {cardsInRound, roundCount} from "../GameScreen/gameSheet";
import {checkCall} from "../../Utils/gameRules";

test('rounds for 2 to 6 players follow floor(104 / players) - 1, going up from 1 and back down', () => {
    const expected: Record<number, number> = {2: 51, 3: 33, 4: 25, 5: 19, 6: 16}
    for (const players of [2, 3, 4, 5, 6]) {
        const rounds = chartRounds(players)
        expect(rounds).toHaveLength(expected[players])
        expect(rounds).toHaveLength(Math.floor(104 / players) - 1)
        expect(rounds[0]).toBe(1)
        expect(rounds[rounds.length - 1]).toBe(1)
        expect(rounds).toEqual(rounds.map((_, i) => cardsInRound(players, i + 1)))
        // up by one, then down by one
        const peak = chartPeak(players)
        rounds.forEach((cards, i) => i && expect(Math.abs(cards - rounds[i - 1])).toBeLessThanOrEqual(1))
        expect(rounds.indexOf(peak)).toBeGreaterThan(0)
    }
    expect(roundCount(4)).toBe(25)
    expect(chartPeak(4)).toBe(13)
})

test('the dealer\'s blocked call is the one that would make the calls add up to the cards, and the game refuses it', () => {
    const {blocked} = calls()
    expect(blocked).toBe(CALL_CARDS - CALLS_BEFORE_DEALER.reduce((a, b) => a + b, 0))
    expect(checkCall(CALL_CARDS, CALLS_BEFORE_DEALER, blocked as number).ok).toBe(false)
    for (let n = 0; n <= CALL_CARDS; n++) if (n !== blocked) expect(checkCall(CALL_CARDS, CALLS_BEFORE_DEALER, n).ok).toBe(true)
    expect(t(STEPS[2].body, STEPS[2].params)).toContain(`${CALL_CARDS} cards`)
})

test('points are 2 per trick, plus 10 for an exact call', () => {
    expect(EXAMPLES.map(e => e.points)).toEqual([14, 2])
    expect(t(STEPS[4].body)).toBe('2 points for every trick, plus 10 if you took exactly what you called.')
})

test('only a round that deals all 52 cards has no trumps: with 2 or 4 players, never with 3, 5 or 6', () => {
    expect([2, 3, 4, 5, 6].filter(noTrumps)).toEqual([2, 4])
})

test('the card-play text states the confirmed rules', () => {
    const play = t(STEPS[3].body, STEPS[3].params)
    expect(play).toMatch(/One 52-card deck/)
    expect(play).toMatch(/random card is turned up to set trumps/)
    expect(play).toMatch(/Follow suit if you can; if not, play any card/)
    expect(play).toMatch(/every card is dealt, that round has no trumps/)
    expect(translate('el', STEPS[3].body, STEPS[3].params)).toMatch(/52/) // the Greek text says it too
    expect(play).not.toMatch(/must (play|use) a trump|forced/i)
})
