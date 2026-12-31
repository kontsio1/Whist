import {loadStatsData} from "../Component/EndGameScreen/useStatsData";
import {getLatestGame} from "./gamesApi";
import {DealerRow, rankPlayers, RoundResult, summarize} from "./gameStats";

// The game the server holds right now, described for the start screen and for the "replace this game?" sheet.

export interface SavedGame {
    names: string[]
    totals: number[]      // points per player, in seating order
    order: number[]       // seats from first place to last (ties keep seating order)
    ranks: number[]       // each seat's place (1, 1, 3 for a tie for first)
    round: number         // the round being played, or the last one when the game is finished
    totalRounds: number
    cards: number         // cards dealt in that round
    finished: boolean
    leaders: string[]     // everyone on the top total
    topTotal: number
    incomplete: boolean   // players saved but no dealer table: hand sizes and dealers are unknown, so it cannot be resumed
}

/** Rounds in a game for this many players: 2 players 51, 3: 33, 4: 25, 5: 19, 6: 16. */
export const roundsInGame = (players: number) => Math.floor(104 / players) - 1

/** The hand size of a round when the server's dealer table is not at hand: the number of the round (right up to the
 *  middle of the game; after it the hands get smaller again, which only the dealer table knows). */
export const cardsInRound = (round: number) => round

export const describeGame = (names: string[], playerRounds: RoundResult[][], hasDealer = true, dealerRows: DealerRow[] = []): SavedGame => {
    const totalRounds = roundsInGame(names.length)
    const totals = playerRounds.map(rs => summarize(rs).total)
    const done = Math.min(...playerRounds.map(rs => rs.length)) // a round counts once every player has a call and a trick
    const finished = done >= totalRounds
    const round = finished ? totalRounds : done + 1
    const {order, ranks} = rankPlayers(totals)
    const topTotal = totals[order[0]]
    return {
        names, totals, order, ranks, round, totalRounds, cards: dealerRows.find(d => d.roundno === round)?.cards ?? cardsInRound(round), finished, topTotal, incomplete: !hasDealer,
        leaders: order.filter(p => totals[p] === topTotal).map(p => names[p]),
    }
}

/** null when the server holds no game; rejects when the server cannot be reached. */
export const loadSavedGame = async (): Promise<SavedGame | null> => {
    const latest = await getLatestGame()
    if (!latest) return null
    const data = await loadStatsData(latest.id)
    if (data.status !== 'ready' || data.names.length === 0) return null
    return describeGame(data.names, data.playerRounds, data.dealerRows.length > 0, data.dealerRows)
}

// ---- every sentence about a saved game lives here, so the wording changes in one place ----

const short = (name: string) => Array.from(name).length > 24 ? `${Array.from(name).slice(0, 23).join('')}…` : name

const who = (game: SavedGame): string => {
    if (game.leaders.length === 1) return short(game.leaders[0])
    if (game.leaders.length === 2) return `${short(game.leaders[0])} and ${short(game.leaders[1])}`
    return `${game.leaders.length} players`
}

/** "Ben leads with 52", "Ben and Dan lead with 52", or nothing before anyone has scored. */
export const leadText = (game: SavedGame): string => {
    if (game.topTotal <= 0) return ''
    const verb = game.leaders.length === 1 ? 'leads' : 'lead'
    return `${who(game)} ${verb} with ${game.topTotal}`
}

/** "Ben won with 52" for a finished game. */
export const winnerText = (game: SavedGame): string =>
    `${who(game)} ${game.leaders.length === 1 ? 'won' : 'tied'} with ${game.topTotal}`

/** What the "Replace this game?" sheet says is lost. True today: starting a new game erases the saved one. */
export const eraseWarning = (game: SavedGame): string => {
    if (game.incomplete) return `The game that was not set up completely (${game.names.length} players) will be erased. This can't be undone.`
    if (game.finished) return `The finished game (${winnerText(game)}) will be erased. This can't be undone.`
    const lead = leadText(game)
    return `The game at round ${game.round}${lead ? ` (${lead})` : ''} will be erased. This can't be undone.`
}
