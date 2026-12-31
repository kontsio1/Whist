import {useCallback, useEffect, useState} from "react";
import {buildRounds, DealerRow, RoundResult, RoundRow} from "../../Utils/gameStats";
import {loadGameRows} from "../../Utils/gamesApi";
import {LoadProblem, problemOf} from "../../Utils/useGameId";

export type GameData =
    { status: 'loading' } | { status: 'error', problem: LoadProblem } |
    { status: 'ready', gameId: number, playerIds: number[], names: string[], playerRounds: RoundResult[][], dealerRows: DealerRow[] }

/** Reads one game from the history server: the players and, per player, the rounds with both a call and the tricks. */
export const loadStatsData = async (gameId: number): Promise<GameData> => {
    const rows = await loadGameRows(gameId)
    // the player in position n is stored in column player<n>
    const calls = rows.calls as unknown as RoundRow[], tricks = rows.tricks as unknown as RoundRow[]
    const playerRounds = rows.names.map((_, i) => buildRounds(`player${i + 1}`, calls, tricks, rows.dealers))
    return {status: 'ready', gameId, playerIds: rows.playerIds, names: rows.names, playerRounds, dealerRows: rows.dealers}
}

/** Loads the game for the statistics screen. A null id (an address that holds no game id) is a game that is not found. */
export const useStatsData = (gameId: number | null): { data: GameData, reload: () => void } => {
    const [data, setData] = useState<GameData>(gameId === null ? {status: 'error', problem: 'missing'} : {status: 'loading'})
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        if (gameId === null) return setData({status: 'error', problem: 'missing'})
        let cancelled = false
        setData({status: 'loading'})
        loadStatsData(gameId).then(result => !cancelled && setData(result)).catch(e => {
            console.log('Could not load the statistics', e)
            if (!cancelled) setData({status: 'error', problem: problemOf(e)})
        })
        return () => {
            cancelled = true
        }
    }, [gameId, attempt])

    const reload = useCallback(() => setAttempt(a => a + 1), [])
    return {data, reload}
}
