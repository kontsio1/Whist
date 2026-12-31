import {useParams} from "react-router-dom";

/** The game id in the address (/game/12): a whole number from 1, or null when the address holds something else. */
export const useGameId = (): number | null => {
    const {gameId} = useParams()
    return gameId !== undefined && /^[1-9]\d{0,9}$/.test(gameId) ? Number(gameId) : null
}

/** What went wrong loading a game: it does not exist, or the server could not be reached. */
export type LoadProblem = 'missing' | 'unreachable'

export const problemOf = (e: unknown): LoadProblem =>
    [400, 404].includes((e as { response?: { status?: number } })?.response?.status ?? 0) ? 'missing' : 'unreachable'
