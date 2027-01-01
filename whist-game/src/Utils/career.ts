// Career statistics, counted on the screen from the games the server holds (loadCareerGames). Pure functions: the
// Statistics landing, the All time ranking and the Player career page all read through here.
//
// Only FINISHED games count, for every figure. A game is won by whoever has the highest total; a tie for first is a
// win for each (as the server's own player statistics do). The place is 1 plus the players who scored more, so a tie
// shares it. Exact % is over every round played (a call and the tricks both known), not the average of game percentages.
import {medalPoints, medalProgress} from "./medals";
import {buildRounds, longestStreak, RoundResult, RoundRow} from "./gameStats";
import {GameRows} from "./gamesApi";
import {PlayingStyle, playingStyleOver} from "./playingStyle";

export const finishedGames = (games: GameRows[]): GameRows[] => games.filter(g => g.status === 'finished')

/** Each seat's total over the rounds that have a score. */
export const seatTotals = (game: GameRows): number[] =>
    game.playerIds.map((_, i) => game.scores.reduce((sum, row) => sum + (Number(row[`player${i + 1}` as keyof typeof row]) || 0), 0))

/** Each seat's finished rounds (a call and the tricks), in round order. */
export const seatRounds = (game: GameRows): RoundResult[][] => {
    const calls = game.calls as unknown as RoundRow[], tricks = game.tricks as unknown as RoundRow[]
    return game.playerIds.map((_, i) => buildRounds(`player${i + 1}`, calls, tricks, game.dealers))
}

const place = (totals: number[], seat: number) => 1 + totals.filter(v => v > totals[seat]).length
const round1 = (n: number) => Math.round(n * 10) / 10
const mean = (values: number[]) => values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length
const share = (part: number, whole: number) => whole === 0 ? null : part / whole * 100

/** One player's finished game. */
export interface PlayedGame {
    gameId: number
    players: number
    score: number
    place: number
    won: boolean
    rounds: RoundResult[]
    rivals: { playerId: number, score: number }[] // everybody else who sat in it
}

/** Everything about a player's finished games, oldest first. */
export const playedGames = (playerId: number, games: GameRows[]): PlayedGame[] =>
    finishedGames(games).flatMap(game => {
        const seat = game.playerIds.indexOf(playerId)
        if (seat < 0) return []
        const totals = seatTotals(game)
        return [{
            gameId: game.gameId, players: game.playerIds.length, score: totals[seat], place: place(totals, seat),
            won: totals[seat] === Math.max(...totals), rounds: seatRounds(game)[seat],
            rivals: game.playerIds.flatMap((id, i) => i === seat ? [] : [{playerId: id, score: totals[i]}]),
        }]
    })

/** A player of any game, with the name they had last. */
export interface KnownPlayer { id: number, name: string, finished: number }

/** Everybody who sat in a game (any status), most finished games first, then by name. */
export const knownPlayers = (games: GameRows[]): KnownPlayer[] => {
    const byId = new Map<number, KnownPlayer>()
    for (const game of games) {
        game.playerIds.forEach((id, i) => byId.set(id, {id, name: game.names[i], finished: byId.get(id)?.finished ?? 0})) // the latest game's spelling wins
    }
    for (const game of finishedGames(games)) game.playerIds.forEach(id => { byId.get(id)!.finished++ })
    return Array.from(byId.values()).sort((a, b) => b.finished - a.finished || a.name.localeCompare(b.name) || a.id - b.id)
}

// ---------------------------------------------------------------- the player career page

export interface Tally { count: number, hits: number }
const tally = (rounds: RoundResult[]): Tally => ({count: rounds.length, hits: rounds.filter(r => r.hit).length})

export interface Rival { playerId: number, name: string, games: number, ahead: number, behind: number, tied: number }

export interface Career {
    games: PlayedGame[]
    totals: { games: number, wins: number, winRate: number | null, average: number | null, exact: number | null, best: number | null }
    form: { places: number[], last: PlayedGame[] }                     // places: 1st, 2nd, 3rd, 4th or lower; last: five newest first
    calls: {
        byCall: (Tally & { call: number, plus: boolean })[]          // 0, 1, 2, 3 and "4 or more"
        bySize: (Tally & { from: number, to: number | null })[]      // hand sizes 1-3, 4-7, 8-10, 11 or more
        dealing: Tally, notDealing: Tally
        misses: { fewer: number, exact: number, more: number }       // rounds won fewer / exactly / more than called
    }
    rivals: { list: Rival[], nemesis: Rival | null, easiest: Rival | null }
    records: {
        best: { gameId: number, score: number } | null, worst: { gameId: number, score: number } | null
        winStreak: number, exactRun: number, style: PlayingStyle
    }
}

export const SIZE_BUCKETS: { from: number, to: number | null }[] = [{from: 1, to: 3}, {from: 4, to: 7}, {from: 8, to: 10}, {from: 11, to: null}]
export const BIG_CALL = 4 // "4+" in the calls table

/** The share of games a player finished ahead of a rival: the smaller, the harder the rival. */
const aheadShare = (r: Rival) => r.ahead / r.games

export const careerOf = (playerId: number, all: GameRows[]): Career => {
    const games = playedGames(playerId, all)
    const rounds = games.flatMap(g => g.rounds)
    const scores = games.map(g => g.score)
    const wins = games.filter(g => g.won).length
    const average = mean(scores)
    const exact = share(rounds.filter(r => r.hit).length, rounds.length)

    // head to head: the games two players both sat in, who finished ahead (a tie is neither)
    const names = new Map(knownPlayers(all).map(p => [p.id, p.name]))
    const byRival = new Map<number, Rival>()
    for (const g of games) for (const r of g.rivals) {
        const rival = byRival.get(r.playerId) ?? {playerId: r.playerId, name: names.get(r.playerId) ?? '', games: 0, ahead: 0, behind: 0, tied: 0}
        rival.games++
        if (g.score > r.score) rival.ahead++
        else if (g.score < r.score) rival.behind++
        else rival.tied++
        byRival.set(r.playerId, rival)
    }
    const list = Array.from(byRival.values()).sort((a, b) => b.games - a.games || a.name.localeCompare(b.name) || a.playerId - b.playerId)
    const hardest = [...list].sort((a, b) => aheadShare(a) - aheadShare(b) || b.games - a.games || a.playerId - b.playerId)
    // a nemesis is a rival the player finished ahead of half the games or less; an easiest rival one they beat more often
    // than not. Whoever beats everybody has no nemesis, whoever loses to everybody no easiest rival (one rival is both cases)
    const nemesis = hardest.length > 0 && aheadShare(hardest[0]) <= 0.5 ? hardest[0] : null
    const easiest = hardest.length > 0 && aheadShare(hardest[hardest.length - 1]) > 0.5 ? hardest[hardest.length - 1] : null

    const byCall = Array.from({length: BIG_CALL + 1}, (_, call) => ({
        call, plus: call === BIG_CALL,
        ...tally(rounds.filter(r => call === BIG_CALL ? r.call >= BIG_CALL : r.call === call)),
    })).filter(row => row.count > 0)
    const sized = rounds.filter(r => r.cards !== undefined)
    const sortedScores = [...games].sort((a, b) => b.score - a.score || b.gameId - a.gameId) // newest first on a tie, as the server does
    let run = 0, winStreak = 0
    for (const g of games) { run = g.won ? run + 1 : 0; winStreak = Math.max(winStreak, run) }

    return {
        games,
        totals: {
            games: games.length, wins, winRate: share(wins, games.length), average: average === null ? null : round1(average), exact,
            best: games.length ? Math.max(...scores) : null,
        },
        form: {
            places: [1, 2, 3, 4].map(p => games.filter(g => p === 4 ? g.place >= 4 : g.place === p).length),
            last: [...games].reverse().slice(0, 5),
        },
        calls: {
            byCall,
            bySize: SIZE_BUCKETS.map(b => ({...b, ...tally(sized.filter(r => r.cards! >= b.from && (b.to === null || r.cards! <= b.to)))})).filter(row => row.count > 0),
            dealing: tally(rounds.filter(r => r.dealt === true)),
            notDealing: tally(rounds.filter(r => r.dealt === false)),
            misses: {
                fewer: rounds.filter(r => r.tricks < r.call).length, exact: rounds.filter(r => r.hit).length,
                more: rounds.filter(r => r.tricks > r.call).length,
            },
        },
        rivals: {list, nemesis, easiest},
        records: {
            best: sortedScores[0] ? {gameId: sortedScores[0].gameId, score: sortedScores[0].score} : null,
            worst: sortedScores.length ? {gameId: sortedScores[sortedScores.length - 1].gameId, score: sortedScores[sortedScores.length - 1].score} : null,
            winStreak,
            exactRun: games.reduce((best, g) => Math.max(best, longestStreak(g.rounds).length), 0), // a run ends with the game
            style: playingStyleOver(games.map(g => ({rounds: g.rounds, players: g.players}))),
        },
    }
}

/** A share as a whole percent for display, or null for a dash. */
export const percent = (v: number | null): number | null => v === null ? null : Math.round(v)

/** The exact-call share of a tally (0-100), null without rounds. */
export const rate = (t: Tally): number | null => share(t.hits, t.count)

// ---------------------------------------------------------------- the All time ranking

export interface AllTimeRow {
    id: number, name: string, games: number, wins: number, average: number, exact: number | null, best: number,
    medals: number, // the medal points: bronze 1, silver 2, gold 3 (Utils/medals)
    rank: number
}
export type RankBy = 'wins' | 'average' | 'exact' | 'medals'
export const RANKS: RankBy[] = ['wins', 'average', 'exact', 'medals']

const valueOf = (row: Omit<AllTimeRow, 'rank'>, by: RankBy) => by === 'wins' ? row.wins : by === 'average' ? row.average : by === 'medals' ? row.medals : row.exact ?? -1

/** Everybody with a finished game, best first on `by` (ties: wins, then average, then exact, then name). Equal values
 *  share a rank (1, 1, 3). */
export const allTime = (all: GameRows[], by: RankBy = 'wins'): AllTimeRow[] => {
    const rows = knownPlayers(all).flatMap(p => {
        const c = careerOf(p.id, all)
        return c.totals.games === 0 ? [] : [{id: p.id, name: p.name, games: c.totals.games, wins: c.totals.wins, average: c.totals.average!, exact: c.totals.exact, best: c.totals.best!, medals: medalPoints(medalProgress(p.id, all))}]
    })
    rows.sort((a, b) => valueOf(b, by) - valueOf(a, by) || b.wins - a.wins || b.average - a.average || (b.exact ?? -1) - (a.exact ?? -1) || a.name.localeCompare(b.name) || a.id - b.id)
    const ranked: AllTimeRow[] = []
    rows.forEach((row, i) => ranked.push({...row, rank: i > 0 && valueOf(rows[i - 1], by) === valueOf(row, by) ? ranked[i - 1].rank : i + 1}))
    return ranked
}
