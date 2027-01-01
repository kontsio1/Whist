// The nine medals and how a player's games earn them. Pure functions on the rows of every game (`GameRows`, in the order
// played), so the cabinet, the All time ranking and the achievement popup all count the same way.
//
// Readings (each one is tested in medals.test.ts):
// - Only finished games count; abandoned games never do. `{live: true}` also feeds the rounds of the game in progress to
//   the medals that are known round by round (Sharpshooter, Lionheart, Zen master, So close, High roller = best total so far).
//   Champion, Comeback kid, Wooden spoon and Regular are only known at the end, so they never use an unfinished game.
// - A round counts once it has both the call and the tricks won (buildRounds), so an unfinished round is ignored.
// - Game total = the sum of the player's round scores. Winner = the highest total; a tie for first is a win for each of
//   them (so when everybody is tied, all share the win). Last = the lowest total, and every player tied on it is last,
//   but when everybody is tied nobody is last. A game with no finished round has no winner and no last place.
// - Sharpshooter: the run of exact calls goes round after round through the player's counted games in the order played
//   and is not cut at a game's end: the last exact calls of one game and the first of the next make one run.
// - Comeback kid: "halfway" = after half of the game's rounds, rounded up (an 11-round game: after 6). Last at halfway =
//   the lowest running total, ties counted as last. It counts when the player also won the game.
// - High roller: the best single-game total over the counted games.
import {buildRounds, RoundResult, RoundRow, longestStreak} from "./gameStats";
import {GameRows} from "./gamesApi";

export type MedalId = 'champion' | 'sharpshooter' | 'lionheart' | 'zen' | 'comeback' | 'highRoller' | 'soClose' | 'spoon' | 'regular'
export type Tier = 0 | 1 | 2 | 3 // 0 = not earned yet, 1 bronze, 2 silver, 3 gold

export interface MedalDef {
    id: MedalId
    icon: string
    /** The counts that earn bronze, silver and gold. */
    targets: readonly [number, number, number]
}

export const MEDALS: readonly MedalDef[] = [
    {id: 'champion', icon: '👑', targets: [1, 5, 15]},
    {id: 'sharpshooter', icon: '🎯', targets: [5, 8, 12]},
    {id: 'lionheart', icon: '🦁', targets: [1, 10, 25]},
    {id: 'zen', icon: '🧘', targets: [10, 30, 60]},
    {id: 'comeback', icon: '🔥', targets: [1, 3, 5]},
    {id: 'highRoller', icon: '💯', targets: [300, 400, 500]},
    {id: 'soClose', icon: '😬', targets: [25, 75, 150]},
    {id: 'spoon', icon: '🥄', targets: [1, 5, 10]},
    {id: 'regular', icon: '🗓️', targets: [5, 20, 50]},
]

export interface MedalProgress {
    id: MedalId
    count: number
    tier: Tier
    /** The count that earns the next tier, null at gold. */
    next: number | null
    /** What is missing for the next tier (0 at gold). */
    toGo: number
    /** How far the count is towards the next tier, 0 to 1 (1 at gold). */
    fraction: number
}

export interface MedalOptions { live?: boolean }

const playerKey = (seat: number) => `player${seat + 1}`
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/** The games that count: finished ones, plus the one in progress when `live`. */
const counted = (games: GameRows[], live?: boolean) =>
    games.filter(g => g.status === 'finished' || (live === true && g.status === 'in_progress'))

interface Tally {
    played: number
    wins: number
    lasts: number
    comebacks: number
    bestScore: number
    rounds: RoundResult[] // every counted round of the player, in the order played
}

const tally = (playerId: number, games: GameRows[]): Tally => {
    const t: Tally = {played: 0, wins: 0, lasts: 0, comebacks: 0, bestScore: 0, rounds: []}
    for (const game of games) {
        const me = game.playerIds.indexOf(playerId)
        if (me < 0) continue
        const rounds = game.playerIds.map((_, seat) =>
            buildRounds(playerKey(seat), game.calls as unknown as RoundRow[], game.tricks as unknown as RoundRow[], game.dealers))
        const totals = rounds.map(rs => sum(rs.map(r => r.score)))
        t.rounds.push(...rounds[me])
        t.bestScore = Math.max(t.bestScore, totals[me])
        if (game.status !== 'finished') continue // the game in progress: only the round medals use it
        t.played++
        if (rounds.every(rs => rs.length === 0)) continue // nothing finished: no winner, no last place
        const top = Math.max(...totals), bottom = Math.min(...totals)
        const won = totals[me] === top
        if (won) t.wins++
        if (totals[me] === bottom && bottom < top) t.lasts++
        if (won && lastAtHalfway(game, rounds, me)) t.comebacks++
    }
    return t
}

/** Was the player at the bottom (ties included) after half of the game's rounds, rounded up? */
const lastAtHalfway = (game: GameRows, rounds: RoundResult[][], me: number): boolean => {
    const numbers = game.dealers.map(d => d.roundno).sort((a, b) => a - b)
    if (numbers.length === 0) return false
    const half = new Set(numbers.slice(0, Math.ceil(numbers.length / 2)))
    const running = rounds.map(rs => sum(rs.filter(r => half.has(r.round)).map(r => r.score)))
    return running[me] === Math.min(...running)
}

const progressOf = (def: MedalDef, count: number): MedalProgress => {
    const tier = def.targets.filter(x => count >= x).length as Tier
    const next = tier === 3 ? null : def.targets[tier]
    return {
        id: def.id, count, tier, next,
        toGo: next === null ? 0 : next - count,
        fraction: next === null ? 1 : Math.min(1, count / next),
    }
}

/** The count, tier and progress of all nine medals for one player, in `MEDALS` order. `games` are in the order played. */
export const medalProgress = (playerId: number, games: GameRows[], options: MedalOptions = {}): MedalProgress[] => {
    const rows = counted(games, options.live)
    const t = tally(playerId, rows)
    const all = t.rounds
    const counts: Record<MedalId, number> = {
        champion: t.wins,
        sharpshooter: longestStreak(all).length,
        lionheart: all.filter(r => r.call >= 4 && r.hit).length,
        zen: all.filter(r => r.call === 0 && r.hit).length,
        comeback: t.comebacks,
        highRoller: t.bestScore,
        soClose: all.filter(r => Math.abs(r.call - r.tricks) === 1).length,
        spoon: t.lasts,
        regular: t.played,
    }
    return MEDALS.map(def => progressOf(def, counts[def.id]))
}

/** The medals a player holds (tier 1 or more). */
export const medalsEarned = (playerId: number, games: GameRows[], options: MedalOptions = {}): { id: MedalId, tier: Tier }[] =>
    medalProgress(playerId, games, options).filter(p => p.tier > 0).map(p => ({id: p.id, tier: p.tier}))

/** The ranking points of a player's medals: bronze 1, silver 2, gold 3. */
export const medalPoints = (progress: MedalProgress[]): number => sum(progress.map(p => p.tier))

/** The medal closest to its next tier: the smallest share still missing (toGo / next); the first in `MEDALS` order on a
 *  tie. Null when every medal is gold. */
export const closestNext = (progress: MedalProgress[]): MedalProgress | null =>
    progress.filter(p => p.next !== null).reduce<MedalProgress | null>(
        (best, p) => best === null || (1 - p.fraction) < (1 - best.fraction) ? p : best, null)
