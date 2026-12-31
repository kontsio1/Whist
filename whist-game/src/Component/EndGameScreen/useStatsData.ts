import {useCallback, useEffect, useState} from "react";
import api from "../../api";
import {user} from "../../Constants";
import {buildRounds, DealerRow, RoundResult, RoundRow} from "../../Utils/gameStats";

export type GameData =
    { status: 'loading' } | { status: 'error' } |
    { status: 'ready', names: string[], playerRounds: RoundResult[][], hasDealer?: boolean, dealerRows?: DealerRow[] }

const LIMIT = {timeout: 15000} // show the error state instead of an endless skeleton when the server does not answer

// A database that has never held a game has no tables yet, so the server answers 404/500 to every request.
// For /users that means "no game yet"; a network error or timeout (no response) is still a real failure.
const noGameYet = (e: any) => [404, 500].includes(e?.response?.status) ? {data: [] as user[]} : Promise.reject(e)

/** Reads the whole game from the existing endpoints: users, calls, tricks and (optionally) the dealer table. */
export const loadStatsData = async (): Promise<GameData> => {
    // /users is the gate: without players there is nothing to ask the other endpoints for
    const users = (await api.get<user[]>('/users', LIMIT).catch(noGameYet)).data
    if (users.length === 0) return {status: 'ready', names: [], playerRounds: []}
    const [calls, tricks, dealer] = await Promise.all([
        api.get<RoundRow[]>('/calls', LIMIT),
        api.get<RoundRow[]>('/tricks', LIMIT),
        // optional: only adds hand sizes and dealers. An answer of 404/500 says there is no dealer table; no answer at all
        // (network error, timeout) says nothing, and is not taken for "no table"
        api.get<DealerRow[]>('/dealer', LIMIT).then(r => ({data: r.data, known: true}))
            .catch(e => ({data: [] as DealerRow[], known: [404, 500].includes(e?.response?.status)})),
    ])
    const names = users.map(u => u.username)
    // the player in position n is stored in column player<n>, like the server's /stats/:player route
    const playerRounds = names.map((_, i) => buildRounds(`player${i + 1}`, calls.data, tricks.data, dealer.data))
    return {status: 'ready', names, playerRounds, hasDealer: dealer.known ? dealer.data.length > 0 : undefined, dealerRows: dealer.data}
}

/** Loads the game from the existing endpoints: users, calls, tricks and (optionally) the dealer table. */
export const useStatsData = (): { data: GameData, reload: () => void } => {
    const [data, setData] = useState<GameData>({status: 'loading'})
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        let cancelled = false
        setData({status: 'loading'})
        loadStatsData().then(result => !cancelled && setData(result)).catch(e => {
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
