// The five "Playing style" measures of the statistics screen's Players tab, each 0 to 100 for one game.
// They use the rounds that have both a call and the tricks won (what buildRounds returns), so a call number a player
// never made counts for nothing (the old skill shape averaged those in as zero). A measure with nothing to measure
// (no call of 2 or more, no miss yet, no rounds) is null: the screen shows a dash and the radar keeps it at the centre.
import {RoundResult} from "./gameStats";

export const MEASURES = ['onTarget', 'boldness', 'bigCalls', 'bounceBack', 'closeness'] as const
export type Measure = typeof MEASURES[number]
export type PlayingStyle = Record<Measure, number | null>

const share = (part: number, whole: number) => whole === 0 ? null : part / whole * 100

/** A player's five measures. `players` is the number of players at the table (the fair share in Boldness). */
export const playingStyle = (rounds: RoundResult[], players: number): PlayingStyle => {
    const n = rounds.length
    const big = rounds.filter(r => r.call >= 2)
    // rounds that follow a missed one (the very next finished round)
    const afterMiss = rounds.filter((r, i) => i > 0 && !rounds[i - 1].hit)
    const sized = rounds.filter(r => r.cards !== undefined) // the hand size is needed for the fair share
    const cards = sized.reduce((sum, r) => sum + (r.cards ?? 0), 0)
    const called = sized.reduce((sum, r) => sum + r.call, 0)
    const off = rounds.reduce((sum, r) => sum + Math.abs(r.call - r.tricks), 0)
    const boldness = share(called * players, 2 * cards) // 50 = an equal share of the tricks
    return {
        onTarget: share(rounds.filter(r => r.hit).length, n),
        boldness: boldness === null ? null : Math.min(100, boldness),
        bigCalls: share(big.filter(r => r.hit).length, big.length),
        bounceBack: share(afterMiss.filter(r => r.hit).length, afterMiss.length),
        closeness: n === 0 ? null : Math.max(0, 100 - off / n * 100),
    }
}

/** The table: each measure averaged over the players that have a number for it. */
export const tableStyle = (styles: PlayingStyle[]): PlayingStyle => {
    const average = (m: Measure) => {
        const values = styles.map(s => s[m]).filter((v): v is number => v !== null)
        return values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length
    }
    return {onTarget: average('onTarget'), boldness: average('boldness'), bigCalls: average('bigCalls'),
        bounceBack: average('bounceBack'), closeness: average('closeness')}
}

/** The number on screen: whole points, or null for a dash. */
export const shown = (v: number | null): number | null => v === null ? null : Math.round(v)

/** Who leads on a measure, in the points that are shown: positive = a ahead, null = no comparison (a dash on a side). */
export const lead = (a: number | null, b: number | null): number | null => {
    const x = shown(a), y = shown(b)
    return x === null || y === null ? null : x - y
}
