import {useCallback, useEffect, useRef, useState} from "react";
import {callsGetRequest, dealerGetRequest, scoresGetRequest, tricksGetRequest, user} from "../Constants";
import {applyPick, Pick, scoreMismatches} from "./optimisticRows";
import {checkCall, checkTrick, othersOf, RuleResult} from "./gameRules";
import {EntryKind, GameRows, loadGameRows, saveEntry} from "./gamesApi";
import {LoadProblem, problemOf} from "./useGameId";

// The game as the server holds it, by game id. The table and the autoplay screen both read and write through the
// server, so it stays the single source of truth and switching screens never loses anything.
export const useGameData = (gameId: number | null) => {
    const [rows, setRows] = useState<GameRows>()
    const [problem, setProblem] = useState<LoadProblem | null>(gameId === null ? 'missing' : null)
    const [loading, setLoading] = useState<boolean>(gameId !== null)
    const [attempt, setAttempt] = useState(0)
    // what the table shows (the server's rows plus the picks still to be saved) and what the server is known to hold
    const shown = useRef<GameRows>()
    const confirmed = useRef<GameRows>()
    const queue = useRef<(Pick & { id: number })[]>([])
    const draining = useRef<Promise<boolean> | null>(null)
    const [failed, setFailed] = useState<(Pick & { id: number }) | null>(null)
    const failedRef = useRef<(Pick & { id: number }) | null>(null)
    const nextId = useRef(1)
    const unmounted = useRef(false)
    useEffect(() => { unmounted.current = false; return () => { unmounted.current = true } }, []) // StrictMode mounts twice

    const show = useCallback((next: GameRows | undefined) => {
        shown.current = next
        setRows(next)
    }, [])

    useEffect(() => {
        if (gameId === null) return
        let cancelled = false
        queue.current = []
        failedRef.current = null
        setFailed(null)
        setLoading(true)
        loadGameRows(gameId).then(r => {
            if (cancelled) return
            confirmed.current = r
            show(r)
            setProblem(null)
        }).catch(error => {
            console.error(error)
            if (!cancelled) setProblem(problemOf(error))
        }).finally(() => !cancelled && setLoading(false))
        return () => { cancelled = true }
    }, [gameId, attempt, show])

    const reload = useCallback(() => setAttempt(a => a + 1), [])

    // Saves the queued picks one after another, in the order they were made. When the queue is empty the server is read
    // once and its figures replace the table's (a difference is logged: the server is the source of truth). A failed save
    // stops the queue: the failed pick and every pick after it go back to what the server holds.
    const drain = useCallback((): Promise<boolean> => {
        if (draining.current) return draining.current
        const run = async (): Promise<boolean> => {
            while (queue.current.length > 0) {
                const job = queue.current[0]
                try {
                    await saveEntry(gameId as number, job.kind, job.roundNo, job.seat, job.value)
                } catch (error) {
                    console.error(error)
                    queue.current = []
                    failedRef.current = job
                    if (confirmed.current) show(confirmed.current)
                    setFailed(job)
                    // the answer may have been lost on its way back: show what the server really holds, when it can be read
                    try {
                        const server = await loadGameRows(gameId as number)
                        if (queue.current.length === 0 && failedRef.current === job && !unmounted.current) {
                            confirmed.current = server
                            if (JSON.stringify(shown.current) !== JSON.stringify(server)) show(server)
                        }
                    } catch (e) { console.error(e) }
                    return false
                }
                queue.current.shift()
                if (confirmed.current) confirmed.current = applyPick(confirmed.current, job)
            }
            try {
                const server = await loadGameRows(gameId as number)
                // a pick made while the server was being read is not in its answer: the next drain reads again
                if (queue.current.length === 0 && !unmounted.current) {
                    const local = shown.current
                    if (local) scoreMismatches(local, server).forEach((m) => console.warn(`Score mismatch, the server's figure is used: ${m}`))
                    confirmed.current = server
                    if (JSON.stringify(local) !== JSON.stringify(server)) show(server)
                }
            } catch (error) {
                console.error(error) // the table keeps the numbers that were saved
            }
            return true
        }
        const promise = run().finally(() => {
            draining.current = null
            if (queue.current.length > 0) drain() // a pick arrived as the last one finished
        })
        draining.current = promise
        return promise
    }, [gameId, show])

    // Both writers check the rules first and return the verdict instead of saving a bad value. An allowed pick is shown
    // at once (the cell, the round's points) and saved in the background; `id` numbers the picks in the order made.
    const submit = useCallback((kind: EntryKind, roundNo: number, player: string, value: number): RuleResult & { id?: number } => {
        const current = shown.current
        if (!current || gameId === null) return {ok: false, message: ''}
        const players = current.names.length
        const cards = current.dealers.find((d) => d.roundno === roundNo)?.cards
        const list = kind === 'call' ? current.calls : current.tricks
        const row = list.find((r) => r.roundno === roundNo)
        if (cards !== undefined) {
            const others = othersOf(row, player, players)
            const verdict = kind === 'call'
                ? checkCall(cards, others, value)
                : checkTrick(cards, others, value, (row as Record<string, number | null | undefined> | undefined)?.[player])
            if (!verdict.ok) return verdict
        }
        const id = nextId.current++
        const job = {id, kind, roundNo, seat: Number(player.replace('player', '')), value}
        show(applyPick(current, job))
        queue.current.push(job)
        failedRef.current = null
        setFailed(null)
        drain()
        return {ok: true, id}
    }, [gameId, show, drain])

    const addCall = (roundNo: number, player: string, value: number) => submit('call', roundNo, player, value)
    const addTrick = (roundNo: number, player: string, value: number) => submit('trick', roundNo, player, value)

    // repeats the save that failed (only that one: the picks made after it are not replayed)
    const retry = () => {
        const job = failedRef.current
        return job ? submit(job.kind, job.roundNo, `player${job.seat}`, job.value) : {ok: true} as RuleResult & { id?: number }
    }

    // resolves true once nothing is waiting to be saved, false when a save failed
    const flush = useCallback(async (): Promise<boolean> => {
        while (queue.current.length > 0 && draining.current) if (!(await draining.current)) return false
        return failedRef.current === null
    }, [])
    const pending = useCallback(() => queue.current.length > 0, [])

    // seats are the players' positions at the table; the id is the seat, as the table has always numbered them
    const playerNames: user[] = (rows?.names ?? []).map((username, i) => ({id: i + 1, username}))
    const playerCalls: callsGetRequest[] | undefined = rows?.calls
    const playerTricks: tricksGetRequest[] | undefined = rows?.tricks
    const playerScores: scoresGetRequest[] | undefined = rows?.scores
    const dealerAndCards: dealerGetRequest[] = rows?.dealers ?? []

    const roundInfo = (roundNo: number) => dealerAndCards.find((d) => d.roundno === roundNo)

    return {
        rows, playerNames, playerCalls, playerTricks, playerScores, dealerAndCards, loading, problem, reload,
        roundInfo, addCall, addTrick, saveFailed: failed !== null, failedPick: failed, retry, flush, pending
    }
}
