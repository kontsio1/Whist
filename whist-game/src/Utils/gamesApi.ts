import api from "../api";
import {displayName} from "../i18n";
import {refusalText} from "./serverErrors";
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
        names: game.players.map(p => displayName(p.nameInGame)),
        dealers: game.rounds.map(r => ({roundno: r.roundNo, cards: r.cards, dealerplayer: String(r.dealerSeat)})),
        calls: rowsWhere(any('calls'), e => e.calls) as unknown as callsGetRequest[],
        tricks: rowsWhere(any('tricks'), e => e.tricks) as unknown as tricksGetRequest[],
        scores: rowsWhere(es => any('calls')(es) && any('tricks')(es), e => e.score) as unknown as scoresGetRequest[],
    }
}

export const loadGameRows = async (id: number): Promise<GameRows> => toRows(await getGame(id))

// ---- player pages, deleting, anonymising and editing a round (server/historyRoutes.js) ----

/** A player's numbers: games played counts every game, the rest only finished games (a tie for first is a win for each). */
export interface PlayerSummary {
    id: number
    name: string
    anonymised: boolean
    gamesPlayed: number
    finishedGames: number
    wins: number
    averageScore: number | null
    best: { gameId: number, score: number } | null
    worst: { gameId: number, score: number } | null
}

/** Every player with their numbers, most games first (the Players list). */
export const getPlayerSummaries = async (): Promise<PlayerSummary[]> => (await api.get<PlayerSummary[]>('/player-stats', REQUEST)).data

export const getPlayerSummary = async (id: number): Promise<PlayerSummary> => {
    const {playerId, ...rest} = (await api.get<Omit<PlayerSummary, 'id'> & { playerId: number }>(`/players/${id}/stats`, REQUEST)).data
    return {id: playerId, ...rest}
}

/** One page of a player's games, newest first. */
export const getPlayerGames = async (id: number, limit = 10, offset = 0) =>
    (await api.get<{ total: number, games: GameSummary[] }>(`/players/${id}/games`, {...REQUEST, params: {limit, offset}})).data

/** Deletes a game and its rounds. The server refuses the game being played (409). */
export const deleteGame = async (id: number) => { await api.delete(`/games/${id}`, REQUEST) }

/** The new label, e.g. "Former player 17". Every game and score stays. */
export const anonymisePlayer = async (id: number): Promise<{ id: number, name: string, gamesKept: number }> =>
    (await api.post(`/players/${id}/anonymise`, undefined, REQUEST)).data

/** How many games deleting this player would delete, and whether one is being played. */
export const getDeleteImpact = async (id: number): Promise<{ games: number, inProgress: boolean }> =>
    (await api.get(`/players/${id}/delete-impact`, REQUEST)).data

/** Deletes a player and the `games` games they sat in (the number the person confirmed; the server checks it). */
export const deletePlayer = async (id: number, games: number) => {
    await api.delete(`/players/${id}`, {...REQUEST, params: games > 0 ? {confirmGames: games} : undefined})
}

export interface RoundEntryInput { seat: number, calls: number | null, tricks: number | null }

/** Replaces one whole round (any game, finished ones too); the server checks the rules and saves all or nothing. */
export const saveRound = async (gameId: number, roundNo: number, entries: RoundEntryInput[]): Promise<GameDetail> =>
    (await api.put<GameDetail>(`/games/${gameId}/rounds/${roundNo}`, {entries}, REQUEST)).data

/** Clears every call and tricks number of one round. A finished game stops being finished. */
export const clearRound = async (gameId: number, roundNo: number): Promise<GameDetail> =>
    (await api.delete<GameDetail>(`/games/${gameId}/rounds/${roundNo}`, REQUEST)).data

/** Points a seat of a game at another existing player. */
export const setSeatPlayer = async (gameId: number, seat: number, playerId: number): Promise<GameDetail> =>
    (await api.put<GameDetail>(`/games/${gameId}/seats/${seat}`, {playerId}, REQUEST)).data

/** Puts the game being played aside as abandoned (nothing is erased); the server refuses any other game (409). */
export const abandonGame = async (id: number): Promise<GameDetail> => (await api.post<GameDetail>(`/games/${id}/abandon`, undefined, REQUEST)).data

/** An anonymised player's name ("Former player 17"), as the server writes it. */
export const isFormerPlayer = (name: string) => /^former player \d+$/i.test(name.trim())

/** Why the server refused a request, in the app's own words (never the server's English text), or the fallback. */
export const messageOf = (e: unknown, fallback: string): string => refusalText(e, fallback)
