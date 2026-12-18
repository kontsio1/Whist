// Pure statistics calculations for the stats screen. They work on the rows the server already returns
// (/calls, /tricks, /dealer), so no extra endpoint is needed.
// Scoring mirrors server/extensionMethods.js: 2 points per trick, +10 when the call was exactly right.

export type RoundRow = { roundno: number } & { [key: string]: number | null | undefined }
export type DealerRow = { roundno: number, cards: number, dealerplayer?: string | number | null }

export interface RoundResult {
    round: number
    cards?: number
    dealt?: boolean // this player was the dealer
    call: number
    tricks: number
    hit: boolean
    score: number
}

export const scoreFor = (call: number, tricks: number) => tricks * 2 + (call === tricks ? 10 : 0)

const isNum = (v: unknown): v is number => typeof v === 'number'
const approx = (a: number, b: number) => Math.abs(a - b) < 1e-9

/** One result per finished round (both the call and the tricks are known), in round order.
 *  Rounds are entered in order, so a skipped unfinished round only matters mid-game; a streak then bridges the gap. */
export const buildRounds = (playerKey: string, calls: RoundRow[], tricks: RoundRow[], dealer: DealerRow[] = []): RoundResult[] => {
    const playerNumber = Number(playerKey.replace('player', ''))
    const tricksByRound = new Map(tricks.map(t => [t.roundno, t[playerKey]]))
    const dealerByRound = new Map(dealer.map(d => [d.roundno, d]))
    return [...calls]
        .sort((a, b) => a.roundno - b.roundno)
        .flatMap(c => {
            const call = c[playerKey]
            const trick = tricksByRound.get(c.roundno)
            if (!isNum(call) || !isNum(trick)) return []
            const d = dealerByRound.get(c.roundno)
            return [{
                round: c.roundno, cards: d?.cards,
                dealt: d?.dealerplayer == null ? undefined : Number(d.dealerplayer) === playerNumber,
                call, tricks: trick, hit: call === trick, score: scoreFor(call, trick)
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

/** Rounds where the call was wrong by exactly one trick. */
export const nearMisses = (rounds: RoundResult[]): number => rounds.filter(r => Math.abs(r.call - r.tricks) === 1).length

/** Average of (call - tricks won) per round: positive = calls too high, negative = calls too low. */
export const callGap = (rounds: RoundResult[]): number =>
    rounds.length ? rounds.reduce((sum, r) => sum + (r.call - r.tricks), 0) / rounds.length : 0

export interface RateRow { key: number, count: number, hits: number, rate: number }

/** For each number of tricks the player called: how often, and how often that call was right. */
export const callBreakdown = (rounds: RoundResult[]): RateRow[] => {
    const groups = new Map<number, RoundResult[]>()
    rounds.forEach(r => groups.set(r.call, [...(groups.get(r.call) ?? []), r]))
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0]).map(([key, rs]: [number, RoundResult[]]) => {
        const hits = rs.filter(r => r.hit).length
        return {key, count: rs.length, hits, rate: hits / rs.length}
    })
}

/** matrix[called][won] = number of rounds. One row per number called (0 to the highest call) and one column per number
 *  won (0 to the most tricks won); empty without rounds. */
export const calledWonMatrix = (rounds: RoundResult[]): number[][] => {
    if (rounds.length === 0) return []
    const calledMax = Math.max(...rounds.map(r => r.call))
    const wonMax = Math.max(...rounds.map(r => r.tricks))
    const matrix = Array.from({length: calledMax + 1}, () => new Array<number>(wonMax + 1).fill(0))
    rounds.forEach(r => matrix[r.call][r.tricks]++)
    return matrix
}

/** The round numbers in which the player called `call` and won `won`. */
export const roundsWhere = (rounds: RoundResult[], call: number, won: number): number[] =>
    rounds.filter(r => r.call === call && r.tricks === won).map(r => r.round)

/** Highest scoring rounds first (the earlier round wins a tie). */
export const topRounds = (rounds: RoundResult[], n: number): RoundResult[] =>
    [...rounds].sort((a, b) => b.score - a.score || a.round - b.round).slice(0, n)

/** The lowest scoring round (the later round wins a tie), or null when it is one of the `topRounds` or no lower than
 *  the best round (every round scored the same). */
export const worstRound = (rounds: RoundResult[], topCount = 2): RoundResult | null => {
    if (rounds.length === 0) return null
    const worst = rounds.reduce((w, r) => (r.score <= w.score ? r : w))
    const top = topRounds(rounds, topCount)
    return top.includes(worst) || worst.score >= top[0].score ? null : worst
}

export interface PlayerSummary {
    played: number
    hits: number
    accuracy: number // share of exact calls, 0 when nothing was played
    total: number
    longestStreak: Streak
    currentStreak: number
    nearMisses: number
    gap: number
    byCall: RateRow[]
    matrix: number[][]
    best: RoundResult[]
    worst: RoundResult | null
    bestScore: RoundResult | null
}

export const summarize = (rounds: RoundResult[]): PlayerSummary => {
    const hits = rounds.filter(r => r.hit).length
    const best = topRounds(rounds, 2)
    return {
        played: rounds.length, hits, accuracy: rounds.length ? hits / rounds.length : 0,
        total: rounds.reduce((sum, r) => sum + r.score, 0),
        longestStreak: longestStreak(rounds), currentStreak: currentStreak(rounds),
        nearMisses: nearMisses(rounds), gap: callGap(rounds), byCall: callBreakdown(rounds),
        matrix: calledWonMatrix(rounds), best, worst: worstRound(rounds), bestScore: best[0] ?? null,
    }
}

/** Players sorted by total (best first, ties keep player order) and each player's rank (1, 1, 3 for a tie for first). */
export const rankPlayers = (totals: number[]): { order: number[], ranks: number[] } => {
    const order = totals.map((_, i) => i).sort((a, b) => totals[b] - totals[a] || a - b)
    const ranks = new Array<number>(totals.length)
    order.forEach((p, i) => {
        ranks[p] = i > 0 && totals[p] === totals[order[i - 1]] ? ranks[order[i - 1]] : i + 1
    })
    return {order, ranks}
}

export const ordinal = (n: number): string => {
    if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`
    const suffix: { [digit: number]: string } = {1: 'st', 2: 'nd', 3: 'rd'}
    return `${n}${suffix[n % 10] ?? 'th'}`
}

export interface Race {
    rounds: number[]       // round numbers, in order (any round at least one player finished)
    cards: (number | undefined)[]
    pts: number[][]        // pts[i][p]: points player p scored in rounds[i] (0 if not finished)
    totals: number[][]     // totals[i][p]: running total after i rounds, so totals[0] is all zeros (length rounds + 1)
}

export const buildRace = (playerRounds: RoundResult[][]): Race => {
    const rounds = Array.from(new Set(playerRounds.flatMap(rs => rs.map(r => r.round)))).sort((a, b) => a - b)
    const cardsByRound = new Map<number, number | undefined>()
    playerRounds.forEach(rs => rs.forEach(r => r.cards !== undefined && cardsByRound.set(r.round, r.cards)))
    const pts = rounds.map(n => playerRounds.map(rs => rs.find(r => r.round === n)?.score ?? 0))
    const totals = [playerRounds.map(() => 0)]
    pts.forEach(row => totals.push(row.map((v, p) => totals[totals.length - 1][p] + v)))
    return {rounds, cards: rounds.map(n => cardsByRound.get(n)), pts, totals}
}

/** Rounds (index into race.totals, so 1 = after the first round) where somebody else took the lead.
 *  A tie keeps the current leader. */
export const leadChanges = (race: Race): { index: number, player: number }[] => {
    const changes: { index: number, player: number }[] = []
    let leader = -1
    race.totals.forEach((row, i) => {
        if (i === 0) return
        const max = Math.max(...row)
        if (leader >= 0 && row[leader] === max) return
        const next = row.indexOf(max)
        if (leader >= 0) changes.push({index: i, player: next})
        leader = next
    })
    return changes
}

export type AwardId = 'streak' | 'sharpshooter' | 'boldest' | 'safe' | 'unlucky' | 'bestRound'

export interface Award {
    id: AwardId
    winners: number[]   // every player sharing the top value
    value: number       // streak length, accuracy 0-1, gap size, near misses or round score
    round?: number      // bestRound: the round of the first winner
}

/** Awards for the game. One is left out when nobody earned it (for example no exact streak above one). */
/** The smallest average gap (tricks per round) worth an award: it is shown with two decimals. */
const MIN_GAP = 0.005

export const buildAwards = (summaries: PlayerSummary[]): Award[] => {
    const pick = (id: AwardId, values: number[], earned: (best: number) => boolean, extra?: (w: number) => Partial<Award>): Award[] => {
        if (values.length === 0) return []
        const best = Math.max(...values)
        if (!earned(best)) return []
        const winners = values.flatMap((v, p) => approx(v, best) ? [p] : [])
        return [{id, winners, value: best, ...extra?.(winners[0])}]
    }
    return [
        ...pick('streak', summaries.map(s => s.longestStreak.length), v => v >= 2),
        ...pick('sharpshooter', summaries.map(s => s.accuracy), v => v > 0),
        ...pick('boldest', summaries.map(s => s.gap), v => v >= MIN_GAP),
        ...pick('safe', summaries.map(s => -s.gap), v => v >= MIN_GAP),
        ...pick('unlucky', summaries.map(s => s.nearMisses), v => v > 0),
        ...pick('bestRound', summaries.map(s => s.bestScore?.score ?? 0), v => v > 0, w => ({round: summaries[w].bestScore?.round})),
    ]
}

/** hits[p][i]: did player p call round race.rounds[i] exactly (false when not finished). */
export const exactCallGrid = (playerRounds: RoundResult[][], race: Race): boolean[][] =>
    playerRounds.map(rs => race.rounds.map(n => rs.find(r => r.round === n)?.hit ?? false))

export const chunk = <T, >(items: T[], size: number): T[][] =>
    Array.from({length: Math.ceil(items.length / size)}, (_, i) => items.slice(i * size, i * size + size))
