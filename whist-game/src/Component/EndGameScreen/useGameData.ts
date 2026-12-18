import {useCallback, useEffect, useState} from "react";
import api from "../../api";
import {user} from "../../Constants";
import {buildRounds, DealerRow, RoundResult, RoundRow} from "../../Utils/gameStats";

export type GameData =
    { status: 'loading' } | { status: 'error' } |
    { status: 'ready', names: string[], playerRounds: RoundResult[][] }

const LIMIT = {timeout: 15000} // show the error state instead of an endless skeleton when the server does not answer

const notFoundAsEmpty = (e: any) => e?.response?.status === 404 ? {data: []} : Promise.reject(e)

/** Loads the game from the existing endpoints: users, calls, tricks and (optionally) the dealer table. */
export const useGameData = (): { data: GameData, reload: () => void } => {
    const [data, setData] = useState<GameData>({status: 'loading'})
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        let cancelled = false
        setData({status: 'loading'})
        Promise.all([
            api.get<user[]>('/users', LIMIT).catch(notFoundAsEmpty), // 404 while there are no players yet
            api.get<RoundRow[]>('/calls', LIMIT),
            api.get<RoundRow[]>('/tricks', LIMIT),
            api.get<DealerRow[]>('/dealer', LIMIT).catch(() => ({data: [] as DealerRow[]})), // optional: only adds hand sizes and dealers
        ]).then(([users, calls, tricks, dealer]) => {
            if (cancelled) return
            const names = users.data.map(u => u.username)
            // the player in position n is stored in column player<n>, like the server's /stats/:player route
            const playerRounds = names.map((_, i) => buildRounds(`player${i + 1}`, calls.data, tricks.data, dealer.data))
            setData({status: 'ready', names, playerRounds})
        }).catch(e => {
            console.log('Could not load the statistics', e)
            if (!cancelled) setData({status: 'error'})
        })
        return () => {
            cancelled = true
        }
    }, [attempt])

    const reload = useCallback(() => setAttempt(a => a + 1), [])
    return {data, reload}
}
