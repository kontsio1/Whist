import {GameData, scoreRound} from "../Autoplay/autoplayFlow";

// Everything the winner screen shows, worked out from what the server already holds (no copy is kept).

export interface Standing {
    player: number // 0-based seat
    name: string
    total: number
    place: number // 1 = first; players level on points share a place (1, 1, 3)
}

export interface WinnerResult {
    standings: Standing[] // best first, level players in table order
    winners: Standing[]
    tied: boolean
    margin: number // winner's lead over the next place; 0 for a tie
    rounds: number // rounds with every trick entered
    totalRounds: number // rounds the game has in all (0 until the first dealer is chosen)
    finished: boolean // every round played and its scores in
    scoresPending: boolean // a round is played but the server has not worked out its scores yet
}

const isNumber = (value: unknown): value is number => typeof value === 'number'

// a round counts once every player has a trick entered
const playedRounds = (data: GameData): number[] =>
    data.tricks
        .filter((row) => data.playerNames.every((_, p) => isNumber((row as unknown as Record<string, unknown>)[`player${p + 1}`])))
        .map((row) => row.roundno)

export const winnerResult = (data: GameData): WinnerResult => {
    const played = playedRounds(data)
    const scoredRounds = data.scores.map(scoreRound)
    const totals = data.playerNames.map((_, p) => data.scores
        .filter((row) => played.includes(scoreRound(row)))
        .reduce((sum, row) => {
            const value = (row as unknown as Record<string, unknown>)[`player${p + 1}`]
            return sum + (isNumber(value) ? value : 0)
        }, 0))
    const order = totals.map((_, p) => p).sort((a, b) => totals[b] - totals[a] || a - b)
    const standings: Standing[] = order.map((player, i) => ({
        player, name: data.playerNames[player], total: totals[player],
        place: i > 0 && totals[order[i - 1]] === totals[player] ? 0 : i + 1
    }))
    // level players take the place of the first of them
    standings.forEach((s, i) => { if (s.place === 0) s.place = standings[i - 1].place })
    const winners = standings.filter((s) => s.place === 1)
    const runnerUp = standings.find((s) => s.place > 1)
    const totalRounds = data.dealers.length
    const scoresPending = played.some((round) => !scoredRounds.includes(round))
    return {
        standings, winners,
        tied: winners.length > 1,
        margin: winners.length > 1 || !runnerUp ? 0 : winners[0].total - runnerUp.total,
        rounds: played.length,
        totalRounds,
        finished: totalRounds > 0 && played.length >= totalRounds && !scoresPending,
        scoresPending
    }
}

// the dealer for the rematch: one seat on from whoever dealt first in this game (seats are 1-based)
export const rematchDealer = (data: GameData): number => {
    const n = data.playerNames.length
    const first = Number(data.dealers.find((d) => d.roundno === 1)?.dealerplayer)
    return (first > 0 && first <= n ? first : 1) % n + 1
}

export const ordinal = (n: number): string => {
    const teen = n % 100 >= 11 && n % 100 <= 13
    const suffix = teen ? 'th' : ({1: 'st', 2: 'nd', 3: 'rd'} as Record<number, string>)[n % 10] ?? 'th'
    return `${n}${suffix}`
}

export const joinNames = (names: string[]): string =>
    names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
