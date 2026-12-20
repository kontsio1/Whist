import {useCallback, useEffect, useRef, useState} from "react";
import api from "../../api";
import {GameData} from "./autoplayFlow";

// a server that does not answer must not freeze the screen
const REQUEST = {timeout: 10000}
// no game yet: the server answers 404 until players have been added
const noRows = (e: any) => {
    if (e?.response?.status === 404) return {data: []}
    throw e
}

// Reads and writes the same server endpoints as the table, and keeps nothing of its own:
// every write is followed by a read, so the table and autoplay always show the same game.
export const useAutoplayGame = () => {
    const [data, setData] = useState<GameData>()
    const [error, setError] = useState<boolean>(false)

    const reload = useCallback(async () => {
        try {
            const [users, calls, tricks, scoreRows] = await Promise.all([
                api.get("/users", REQUEST).catch(noRows), api.get("/calls", REQUEST), api.get("/tricks", REQUEST), api.get("/scores", REQUEST)
            ])
            // the dealer table only exists once the first dealer has been chosen
            const dealers = await api.get("/dealer", REQUEST).then((r) => r.data, (e) => {
                if (e?.response?.status === 404) return []
                throw e
            })
            setData({
                playerNames: users.data.map((u: {username: string}) => u.username),
                dealers, calls: calls.data, tricks: tricks.data, scores: scoreRows.data
            })
            setError(false)
        } catch (e) {
            console.error(e)
            setError(true)
        }
    }, [])

    useEffect(() => {
        reload()
    }, [reload])

    // the server works the scores out a moment after a write, so look once more shortly afterwards
    const mounted = useRef(true)
    useEffect(() => () => { mounted.current = false }, [])
    // posts as it is told: callers must already have passed the shared rule checks (checkCall / checkTrick in
    // autoplayFlow), unlike the table's useGameData, which checks inside its own add* functions
    const write = async (path: string, body: object) => {
        await api.post(path, body, REQUEST)
        await reload()
        setTimeout(() => mounted.current && reload(), 800)
    }
    // choosing the first dealer rebuilds the server's dealer table
    const setDealer = (player: number) => write("/dealer", {firstToDeal: player})
    const setCall = (round: number, player: number, value: number) =>
        write("/call", {roundNo: round, [`player${player + 1}`]: value})
    const setTrick = (round: number, player: number, value: number) =>
        write("/trick", {roundNo: round, [`player${player + 1}`]: value})

    return {data, error, reload, setDealer, setCall, setTrick}
}
