import {useRef, useState} from "react";
import {GameData} from "../Autoplay/autoplayFlow";
import {createGame, getLatestGame} from "../../Utils/gamesApi";
import {rematchDealer} from "./winnerResult";

// A rematch is the same players in a fresh game, with the first deal one seat on. It is one call: the server makes
// the game from the same player ids, keeps the finished one in its history, and answers with the new game.
export const useRematch = (data: GameData | undefined, onDone: (newGameId: number) => void | Promise<void>) => {
    const [busy, setBusy] = useState(false)
    const [failed, setFailed] = useState(false)
    // set when another game is in progress: a new game keeps it as abandoned, so the second tap is the go-ahead
    const [confirming, setConfirming] = useState(false)
    // worked out from the game that has just finished, and kept, so trying again asks for the same dealer
    const dealer = useRef<number>()

    const rematch = async () => {
        if (!data || busy) return
        dealer.current ??= rematchDealer(data)
        setBusy(true)
        setFailed(false)
        try {
            if (!confirming) {
                // reached from Back or a bookmark while a newer game is being played: say what the rematch does to it
                const latest = await getLatestGame()
                if (latest && latest.id !== data.gameId && latest.status === 'in_progress') {
                    setConfirming(true)
                    return
                }
            }
            const game = await createGame(data.playerIds, dealer.current)
            await onDone(game.id)
        } catch (e) {
            console.error(e)
            setFailed(true)
        } finally {
            setBusy(false)
        }
    }
    return {rematch, busy, failed, confirming}
}
