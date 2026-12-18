import {useCallback, useEffect, useState} from "react";
import api from "../api";
import {
    callsGetRequest,
    callsPostRequest,
    dealerGetRequest,
    dealerPostRequest,
    scoresGetRequest,
    tricksGetRequest,
    tricksPostRequest,
    user
} from "../Constants";
import {checkCall, checkTrick, othersOf, RuleResult} from "./gameRules";

// The game as the server holds it. The table and the autoplay screen both read and write through this hook,
// so the server stays the single source of truth and switching screens never loses anything.
export const useGameData = () => {
    const [playerNames, setPlayerNames] = useState<user[]>([])
    const [playerCalls, setPlayerCalls] = useState<callsGetRequest[]>()
    const [playerTricks, setPlayerTricks] = useState<tricksGetRequest[]>()
    const [playerScores, setPlayerScores] = useState<scoresGetRequest[]>()
    const [dealerAndCards, setDealerAndCards] = useState<dealerGetRequest[]>([])
    const [loading, setLoading] = useState<boolean>(true)

    const fetchRounds = useCallback(async () => {
        const [calls, tricks, scores] = await Promise.all([
            api.get("/calls"), api.get("/tricks"), api.get("/scores")
        ])
        setPlayerCalls(calls.data)
        setPlayerTricks(tricks.data)
        setPlayerScores(scores.data)
    }, [])

    const fetchDealers = useCallback(async () => {
        const resp = await api.get("/dealer")
        setDealerAndCards(resp.data)
    }, [])

    useEffect(() => {
        const load = async () => {
            setLoading(true)
            const users = await api.get("/users")
            setPlayerNames(users.data)
            await Promise.all([fetchDealers(), fetchRounds()])
            setLoading(false)
        }
        load().catch((error) => {
            console.error(error)
            setLoading(false)
        })
    }, [fetchDealers, fetchRounds])

    const roundInfo = (roundNo: number) => dealerAndCards.find((d) => d.roundno === roundNo)

    // Both writers check the rules first and return the verdict instead of posting a bad value.
    const addCall = async (roundNo: number, player: string, value: number): Promise<RuleResult> => {
        const cards = roundInfo(roundNo)?.cards
        const row = playerCalls?.find((c) => c.roundno === roundNo)
        if (cards !== undefined) {
            const verdict = checkCall(cards, othersOf(row, player, playerNames.length), value)
            if (!verdict.ok) return verdict
        }
        const newCall: callsPostRequest = {roundNo, [player]: value}
        await api.post("/call", newCall)
        await fetchRounds()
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
        const newTrick: tricksPostRequest = {roundNo, [player]: value}
        await api.post("/trick", newTrick)
        await fetchRounds()
        return {ok: true}
    }

    // choosing the first dealer rebuilds the server's dealer table, so read it again afterwards
    const addDealer = async (newDealer: dealerPostRequest) => {
        await api.post("/dealer", newDealer)
        await fetchDealers()
    }

    return {
        playerNames, playerCalls, playerTricks, playerScores, dealerAndCards, loading,
        roundInfo, addCall, addTrick, addDealer
    }
}
