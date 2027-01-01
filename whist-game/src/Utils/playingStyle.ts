// The five "Playing style" measures of the statistics screen's Players tab, each 0 to 100 for one game.
// They use the rounds that have both a call and the tricks won (what buildRounds returns), so a call number a player
// never made counts for nothing (the old skill shape averaged those in as zero). A measure with nothing to measure
// (no call of 2 or more, no miss yet, no rounds) is null: the screen shows a dash and the radar keeps it at the centre.
import {RoundResult} from "./gameStats";

export const MEASURES = ['onTarget', 'boldness', 'bigCalls', 'bounceBack', 'closeness'] as const
export type Measure = typeof MEASURES[number]
export type PlayingStyle = Record<Measure, number | null>

const share = (part: number, whole: number) => whole === 0 ? null : part / whole * 100

/** The five measures over one or more games of one player. Every game is judged on its own (the round after a miss
 *  must be in the same game, the fair share depends on that game's table size), then the counts are pooled. */
export const playingStyleOver = (games: { rounds: RoundResult[], players: number }[]): PlayingStyle => {
    let n = 0, hits = 0, bigN = 0, bigHits = 0, afterN = 0, afterHits = 0, cards = 0, fair = 0, off = 0
    for (const {rounds, players} of games) {
        rounds.forEach((r, i) => {
            n++
            off += Math.abs(r.call - r.tricks)
            if (r.hit) hits++
            if (r.call >= 2) { bigN++; if (r.hit) bigHits++ }
            if (i > 0 && !rounds[i - 1].hit) { afterN++; if (r.hit) afterHits++ } // follows a missed round (the very next finished one)
            if (r.cards !== undefined) { cards += r.cards; fair += r.call * players } // the hand size is needed for the fair share
        })
    }
    const boldness = share(fair, 2 * cards) // 50 = an equal share of the tricks
    return {
        onTarget: share(hits, n),
        boldness: boldness === null ? null : Math.min(100, boldness),
        bigCalls: share(bigHits, bigN),
        bounceBack: share(afterHits, afterN),
        closeness: n === 0 ? null : Math.max(0, 100 - off / n * 100),
    }
}

/** A player's five measures in one game. `players` is the number of players at the table (the fair share in Boldness). */
export const playingStyle = (rounds: RoundResult[], players: number): PlayingStyle => playingStyleOver([{rounds, players}])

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
