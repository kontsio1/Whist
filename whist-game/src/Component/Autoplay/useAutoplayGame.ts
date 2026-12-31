import {useCallback, useEffect, useRef, useState} from "react";
import {GameData} from "./autoplayFlow";
import {loadGameRows, saveEntry} from "../../Utils/gamesApi";
import {problemOf} from "../../Utils/useGameId";

// Reads and writes the game on the history server, by game id, and keeps nothing of its own:
// every write is followed by a read, so the table and autoplay always show the same game.
export const useAutoplayGame = (gameId: number | null) => {
    const [data, setData] = useState<GameData>()
    const [error, setError] = useState<boolean>(gameId === null)
    const [missing, setMissing] = useState<boolean>(gameId === null)

    const reload = useCallback(async () => {
        if (gameId === null) return
        try {
            const rows = await loadGameRows(gameId)
            setData({
                gameId: rows.gameId, playerIds: rows.playerIds, playerNames: rows.names,
                dealers: rows.dealers, calls: rows.calls, tricks: rows.tricks, scores: rows.scores
            })
            setError(false)
            setMissing(false)
        } catch (e) {
            console.error(e)
            setError(true)
            setMissing(problemOf(e) === 'missing')
        }
    }, [gameId])

    useEffect(() => {
        reload()
    }, [reload])

    // the server works the scores out a moment after a write, so look once more shortly afterwards
    const mounted = useRef(true)
    useEffect(() => () => { mounted.current = false }, [])
    // saves as it is told: callers must already have passed the shared rule checks (checkCall / checkTrick in
    // autoplayFlow), unlike the table's useGameData, which checks inside its own add* functions
    const write = async (kind: 'call' | 'trick', round: number, player: number, value: number) => {
        await saveEntry(gameId as number, kind, round, player + 1, value)
        await reload()
        setTimeout(() => mounted.current && reload(), 800)
    }
    const setCall = (round: number, player: number, value: number) => write('call', round, player, value)
    const setTrick = (round: number, player: number, value: number) => write('trick', round, player, value)

    return {data, error, missing, reload, setCall, setTrick}
}
