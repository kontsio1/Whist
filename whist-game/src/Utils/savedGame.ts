import {loadStatsData} from "../Component/EndGameScreen/useStatsData";
import {getLatestGame} from "./gamesApi";
import {t} from "../i18n";
import {DealerRow, rankPlayers, RoundResult, summarize} from "./gameStats";

// The newest game on the server, described for the start screen and for the "start a new game?" sheet.

export interface SavedGame {
    id: number
    names: string[]
    totals: number[]      // points per player, in seating order
    order: number[]       // seats from first place to last (ties keep seating order)
    ranks: number[]       // each seat's place (1, 1, 3 for a tie for first)
    round: number         // the round being played, or the last one when the game is finished
    totalRounds: number
    cards: number         // cards dealt in that round
    finished: boolean
    abandoned?: boolean   // the server's status for it (set when loaded; a game on the scoresheet is not finished just because it is not in progress)
    leaders: string[]     // everyone on the top total
    topTotal: number
}

/** Rounds in a game for this many players: 2 players 51, 3: 33, 4: 25, 5: 19, 6: 16. */
export const roundsInGame = (players: number) => Math.floor(104 / players) - 1

/** The hand size of a round when the server's dealer table is not at hand: the number of the round (right up to the
 *  middle of the game; after it the hands get smaller again, which only the dealer table knows). */
export const cardsInRound = (round: number) => round

export const describeGame = (id: number, names: string[], playerRounds: RoundResult[][], dealerRows: DealerRow[] = []): SavedGame => {
    const totalRounds = roundsInGame(names.length)
    const totals = playerRounds.map(rs => summarize(rs).total)
    const done = Math.min(...playerRounds.map(rs => rs.length)) // a round counts once every player has a call and a trick
    const finished = done >= totalRounds
    const round = finished ? totalRounds : done + 1
    const {order, ranks} = rankPlayers(totals)
    const topTotal = totals[order[0]]
    return {
        id, names, totals, order, ranks, round, totalRounds, cards: dealerRows.find(d => d.roundno === round)?.cards ?? cardsInRound(round), finished, topTotal,
        leaders: order.filter(p => totals[p] === topTotal).map(p => names[p]),
    }
}

/** The newest game: the one in progress, or the one that finished last. null when the server holds no game; rejects when
 *  the server cannot be reached. */
export const loadSavedGame = async (): Promise<SavedGame | null> => {
    const latest = await getLatestGame()
    if (!latest) return null
    const data = await loadStatsData(latest.id)
    if (data.status !== 'ready' || data.names.length === 0) return null
    return {...describeGame(data.gameId, data.names, data.playerRounds, data.dealerRows), abandoned: latest.status === 'abandoned'}
}

// ---- every sentence about a saved game lives here, so the wording changes in one place ----

const short = (name: string) => Array.from(name).length > 24 ? `${Array.from(name).slice(0, 23).join('')}…` : name

const who = (game: SavedGame): string => {
    if (game.leaders.length === 1) return short(game.leaders[0])
    if (game.leaders.length === 2) return t('saved.two', {a: short(game.leaders[0]), b: short(game.leaders[1])})
    return t('saved.many', {count: game.leaders.length})
}

/** "Ben leads with 52", "Ben and Dan lead with 52", or nothing before anyone has scored. */
export const leadText = (game: SavedGame): string => {
    if (game.topTotal <= 0) return ''
    return t('saved.leads', {count: game.leaders.length, who: who(game), points: game.topTotal})
}

/** "Ben won with 52" for a finished game. */
export const winnerText = (game: SavedGame): string =>
    t('saved.won', {count: game.leaders.length, who: who(game), points: game.topTotal})

/** What the "Start a new game?" sheet says happens to the game in progress: nothing is lost, it is kept as abandoned. */
// Assumes the newest game is never already abandoned: only creating a game abandons one, and that game is then not the
// newest. When a past-games list lets people resume older games this stops being true, and Home and this sentence change.
export const abandonWarning = (game: SavedGame): string => {
    const lead = leadText(game)
    return lead ? t('saved.abandonLead', {round: game.round, lead}) : t('saved.abandon', {round: game.round})
}
