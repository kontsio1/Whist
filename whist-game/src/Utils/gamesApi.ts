import api from "../api";
import {callsGetRequest, dealerGetRequest, scoresGetRequest, tricksGetRequest} from "../Constants";

// The game history server: players and games by id (see server/db/SCHEMA.md). Every screen reads and writes the game
// through here, so the id-based endpoints are named in one place.

const REQUEST = {timeout: 10000} // a server that does not answer must not freeze a screen

export type GameStatus = 'in_progress' | 'finished' | 'abandoned'

export interface Player {
    id: number
    name: string
    gamesPlayed: number
}

export interface GameSummary {
    id: number
    status: GameStatus
    startedAt: string
    finishedAt: string | null
    playerCount: number
    roundsPlayed: number
    totalRounds: number
    players: { seat: number, playerId: number, name: string, totalScore: number }[]
}

export interface GameEntry {
    seat: number
    calls: number | null
    tricks: number | null
    score: number | null
}

export interface GameDetail {
    id: number
    status: GameStatus
    startedAt: string
    finishedAt: string | null
    playerCount: number
    players: { seat: number, playerId: number, name: string, nameInGame: string, totalScore: number }[]
    rounds: { roundNo: number, cards: number, dealerSeat: number, entries: GameEntry[] }[]
}

export type EntryKind = 'call' | 'trick'

export const getPlayers = async (): Promise<Player[]> => (await api.get<Player[]>('/players', REQUEST)).data

/** The player with this name (any case, extra spaces), created when new. */
export const createPlayer = async (name: string): Promise<Player> => (await api.post<Player>('/players', {name}, REQUEST)).data

/** One page of games, newest first; `status` keeps only games in that state. */
export const getGames = async (limit = 20, offset = 0, status?: GameStatus) =>
    (await api.get<{ total: number, games: GameSummary[] }>('/games', {...REQUEST, params: {limit, offset, status}})).data

/** The game in progress, or the newest game when none is: the one that finished last, or was abandoned last. Resuming an
 *  old game makes it the game in progress, so the game in progress is not always the newest one. */
export const getLatestGame = async (): Promise<GameSummary | null> =>
    (await getGames(1, 0, 'in_progress')).games[0] ?? (await getGames(1)).games[0] ?? null

export const getGame = async (id: number): Promise<GameDetail> => (await api.get<GameDetail>(`/games/${id}`, REQUEST)).data

/** Starts a game from existing player ids and/or new names, in seating order; `firstToDeal` is the 1-based seat.
 *  The game in progress, if any, is kept as abandoned. */
export const createGame = async (players: (number | string)[], firstToDeal: number): Promise<GameDetail> =>
    (await api.post<GameDetail>('/games', {players, firstToDeal}, REQUEST)).data

/** Puts a saved (abandoned or in-progress) game back in progress. The game that was in progress is kept as abandoned.
 *  A finished game cannot be resumed (the server answers 409): use Rematch. */
export const resumeGame = async (id: number): Promise<GameDetail> => (await api.post<GameDetail>(`/games/${id}/resume`, undefined, REQUEST)).data

/** Saves one call or one tricks-won number of a game (`seat` is 1-based); the server works the score out. */
export const saveEntry = async (gameId: number, kind: EntryKind, roundNo: number, seat: number, value: number) => {
    await api.post(`/games/${gameId}/${kind}`, {roundNo, [`player${seat}`]: value}, REQUEST)
}

export interface PlayerStats {
    accuracy: number
    precision: (number | null)[]
    recall: (number | null)[]
    F1Score: (number | null)[]
}

/** The confusion-matrix numbers of one player in one game, or null when the player has no completed round. */
export const getPlayerStats = async (gameId: number, playerId: number): Promise<PlayerStats | null> =>
    (await api.get<{ confusion: PlayerStats | null }>(`/games/${gameId}/players/${playerId}/stats`, REQUEST)).data.confusion

// ---- the game as the screens read it: one row per round, one column per player ----

/** A game in the row shape the table, autoplay, winner and statistics screens work on (`player1` is seat 1). */
export interface GameRows {
    gameId: number
    status: GameStatus
    playerIds: number[]
    names: string[]
    dealers: dealerGetRequest[]
    calls: callsGetRequest[]
    tricks: tricksGetRequest[]
    scores: scoresGetRequest[]
}

type Row = { roundno: number } & Record<string, number | null>

/** Rebuilds the rows of the old wide tables from a game's detail: a calls (or tricks) row exists once any player has
 *  a value of that kind, a scores row once the round has both kinds; a missing value is null. */
export const toRows = (game: GameDetail): GameRows => {
    const row = (roundNo: number, entries: GameEntry[], pick: (e: GameEntry) => number | null) => {
        const r: Row = {roundno: roundNo}
        game.players.forEach(p => { r[`player${p.seat}`] = pick(entries.find(e => e.seat === p.seat) ?? {seat: p.seat, calls: null, tricks: null, score: null}) })
        return r
    }
    const rowsWhere = (keep: (e: GameEntry[]) => boolean, pick: (e: GameEntry) => number | null) =>
        game.rounds.filter(r => keep(r.entries)).map(r => row(r.roundNo, r.entries, pick))
    const any = (field: 'calls' | 'tricks') => (entries: GameEntry[]) => entries.some(e => e[field] !== null)
    return {
        gameId: game.id,
        status: game.status,
        playerIds: game.players.map(p => p.playerId),
        names: game.players.map(p => p.nameInGame),
        dealers: game.rounds.map(r => ({roundno: r.roundNo, cards: r.cards, dealerplayer: String(r.dealerSeat)})),
        calls: rowsWhere(any('calls'), e => e.calls) as unknown as callsGetRequest[],
        tricks: rowsWhere(any('tricks'), e => e.tricks) as unknown as tricksGetRequest[],
        scores: rowsWhere(es => any('calls')(es) && any('tricks')(es), e => e.score) as unknown as scoresGetRequest[],
    }
}

export const loadGameRows = async (id: number): Promise<GameRows> => toRows(await getGame(id))
