import {useCallback, useEffect, useState} from "react";
import {callsGetRequest, dealerGetRequest, scoresGetRequest, tricksGetRequest, user} from "../Constants";
import {checkCall, checkTrick, othersOf, RuleResult} from "./gameRules";
import {GameRows, loadGameRows, saveEntry} from "./gamesApi";
import {LoadProblem, problemOf} from "./useGameId";

// The game as the server holds it, by game id. The table and the autoplay screen both read and write through the
// server, so it stays the single source of truth and switching screens never loses anything.
export const useGameData = (gameId: number | null) => {
    const [rows, setRows] = useState<GameRows>()
    const [problem, setProblem] = useState<LoadProblem | null>(gameId === null ? 'missing' : null)
    const [loading, setLoading] = useState<boolean>(gameId !== null)
    const [attempt, setAttempt] = useState(0)

    const refresh = useCallback(async () => {
        if (gameId !== null) setRows(await loadGameRows(gameId))
    }, [gameId])

    useEffect(() => {
        if (gameId === null) return
        let cancelled = false
        setLoading(true)
        loadGameRows(gameId).then(r => {
            if (cancelled) return
            setRows(r)
            setProblem(null)
        }).catch(error => {
            console.error(error)
            if (!cancelled) setProblem(problemOf(error))
        }).finally(() => !cancelled && setLoading(false))
        return () => { cancelled = true }
    }, [gameId, attempt])

    const reload = useCallback(() => setAttempt(a => a + 1), [])

    // seats are the players' positions at the table; the id is the seat, as the table has always numbered them
    const playerNames: user[] = (rows?.names ?? []).map((username, i) => ({id: i + 1, username}))
    const playerCalls: callsGetRequest[] | undefined = rows?.calls
    const playerTricks: tricksGetRequest[] | undefined = rows?.tricks
    const playerScores: scoresGetRequest[] | undefined = rows?.scores
    const dealerAndCards: dealerGetRequest[] = rows?.dealers ?? []

    const roundInfo = (roundNo: number) => dealerAndCards.find((d) => d.roundno === roundNo)
    const seatOf = (player: string) => Number(player.replace('player', ''))

    // Both writers check the rules first and return the verdict instead of saving a bad value.
    const addCall = async (roundNo: number, player: string, value: number): Promise<RuleResult> => {
        const cards = roundInfo(roundNo)?.cards
        const row = playerCalls?.find((c) => c.roundno === roundNo)
        if (cards !== undefined) {
            const verdict = checkCall(cards, othersOf(row, player, playerNames.length), value)
            if (!verdict.ok) return verdict
        }
        await saveEntry(gameId as number, 'call', roundNo, seatOf(player), value)
        await refresh()
        return {ok: true}
    }

    const addTrick = async (roundNo: number, player: string, value: number): Promise<RuleResult> => {
        const cards = roundInfo(roundNo)?.cards
        const row = playerTricks?.find((t) => t.roundno === roundNo)
        if (cards !== undefined) {
            const current = (row as Record<string, number | null | undefined> | undefined)?.[player]
            const verdict = checkTrick(cards, othersOf(row, player, playerNames.length), value, current)
            if (!verdict.ok) return verdict
        }
        await saveEntry(gameId as number, 'trick', roundNo, seatOf(player), value)
        await refresh()
        return {ok: true}
    }

    return {
        playerNames, playerCalls, playerTricks, playerScores, dealerAndCards, loading, problem, reload,
        roundInfo, addCall, addTrick
    }
}
