// Pure statistics calculations for the stats screen. They work on the rows the server already returns
// (/calls, /tricks, /dealer), so no new endpoint is needed.
// Scoring mirrors server/extensionMethods.js: 2 points per trick, +10 when the call was exactly right.

export type RoundRow = { roundno: number } & { [key: string]: number | null | undefined }
export type DealerRow = { roundno: number, cards: number }

export interface RoundResult {
    round: number
    cards?: number
    call: number
    tricks: number
    hit: boolean
    score: number
}

export const scoreFor = (call: number, tricks: number) => tricks * 2 + (call === tricks ? 10 : 0)

const isNum = (v: unknown): v is number => typeof v === 'number'

/** One result per finished round (both the call and the tricks are known), in round order.
 *  Rounds are entered in order, so a skipped unfinished round only matters mid-game; a streak then bridges the gap. */
export const buildRounds = (playerKey: string, calls: RoundRow[], tricks: RoundRow[], dealer: DealerRow[] = []): RoundResult[] => {
    const tricksByRound = new Map(tricks.map(t => [t.roundno, t[playerKey]]))
    const cardsByRound = new Map(dealer.map(d => [d.roundno, d.cards]))
    return [...calls]
        .sort((a, b) => a.roundno - b.roundno)
        .flatMap(c => {
            const call = c[playerKey]
            const trick = tricksByRound.get(c.roundno)
            if (!isNum(call) || !isNum(trick)) return []
            return [{
                round: c.roundno, cards: cardsByRound.get(c.roundno), call, tricks: trick,
                hit: call === trick, score: scoreFor(call, trick)
            }]
        })
}

export interface Streak { length: number, startRound: number | null, endRound: number | null }

/** Longest run of consecutive correct calls (the earliest one wins a tie). */
export const longestStreak = (rounds: RoundResult[]): Streak => {
    let best: Streak = {length: 0, startRound: null, endRound: null}
    let run = 0
    rounds.forEach((r, i) => {
        run = r.hit ? run + 1 : 0
        if (run > best.length) best = {length: run, startRound: rounds[i - run + 1].round, endRound: r.round}
    })
    return best
}

/** The run of correct calls that is still going at the last finished round. */
export const currentStreak = (rounds: RoundResult[]): number => {
    let run = 0
    for (let i = rounds.length - 1; i >= 0 && rounds[i].hit; i--) run++
    return run
}

export interface RateRow { key: number, count: number, hits: number, rate: number }

const toRateRows = (groups: Map<number, RoundResult[]>): RateRow[] =>
    Array.from(groups.entries()).sort((a, b) => a[0] - b[0]).map(([key, rs]: [number, RoundResult[]]) => {
        const hits = rs.filter(r => r.hit).length
        return {key, count: rs.length, hits, rate: hits / rs.length}
    })

const groupBy = (rounds: RoundResult[], keyOf: (r: RoundResult) => number | undefined) => {
    const groups = new Map<number, RoundResult[]>()
    rounds.forEach(r => {
        const k = keyOf(r)
        if (k !== undefined) groups.set(k, [...(groups.get(k) ?? []), r])
    })
    return groups
}

/** For each number of tricks the player called: how often, and how often that call was right. */
export const callBreakdown = (rounds: RoundResult[]): RateRow[] => toRateRows(groupBy(rounds, r => r.call))

export const HAND_SIZES = [
    {key: 0, label: '1-4 cards', max: 4},
    {key: 1, label: '5-8 cards', max: 8},
    {key: 2, label: '9+ cards', max: Infinity},
]

/** Success rate by hand size bucket (see HAND_SIZES; key is the bucket index). Rounds without a known hand size are left out. */
export const hitRateByHandSize = (rounds: RoundResult[]): RateRow[] =>
    toRateRows(groupBy(rounds, r => r.cards === undefined ? undefined : HAND_SIZES.findIndex(h => r.cards! <= h.max)))

/** Highest and lowest scoring round (the earliest one wins a tie). */
export const bestAndWorst = (rounds: RoundResult[]): { best: RoundResult, worst: RoundResult } | null => {
    if (rounds.length === 0) return null
    let best = rounds[0], worst = rounds[0]
    rounds.forEach(r => {
        if (r.score > best.score) best = r
        if (r.score < worst.score) worst = r
    })
    return {best, worst}
}

export interface Bias {
    exact: number
    under: number // won more tricks than called
    over: number  // won fewer tricks than called
    avgDiff: number // average of (tricks - call); positive = tends to under-call
}

export const callBias = (rounds: RoundResult[]): Bias => {
    const under = rounds.filter(r => r.tricks > r.call).length
    const over = rounds.filter(r => r.tricks < r.call).length
    const diff = rounds.reduce((sum, r) => sum + (r.tricks - r.call), 0)
    return {exact: rounds.length - under - over, under, over, avgDiff: rounds.length ? diff / rounds.length : 0}
}

/** Running total of the score after each finished round. */
export const cumulativeScores = (rounds: RoundResult[]): { round: number, total: number }[] => {
    let total = 0
    return rounds.map(r => ({round: r.round, total: total += r.score}))
}
