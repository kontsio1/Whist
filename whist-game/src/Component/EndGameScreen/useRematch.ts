import {useRef, useState} from "react";
import api from "../../api";
import {GameData} from "../Autoplay/autoplayFlow";
import {rematchDealer} from "./winnerResult";

const REQUEST = {timeout: 10000}

// A rematch is the same players in a fresh game, with the first deal one seat on.
// Both steps use the server calls the setup screen and the table already make: the players list
// starts a clean game, then the first dealer is chosen.
export const useRematch = (data: GameData | undefined, onDone: () => void | Promise<void>) => {
    const [busy, setBusy] = useState(false)
    const [failed, setFailed] = useState(false)
    // worked out from the game that has just finished, and kept: if the second call fails the new game
    // already exists, and trying again must not move the dealer on a second time
    const dealer = useRef<number>()

    const rematch = async () => {
        if (!data || busy) return
        dealer.current ??= rematchDealer(data)
        setBusy(true)
        setFailed(false)
        try {
            await api.post("/users", data.playerNames.map((username) => ({username})), REQUEST)
            await api.post("/dealer", {firstToDeal: dealer.current}, REQUEST)
            await onDone()
        } catch (e) {
            console.error(e)
            setFailed(true)
        } finally {
            setBusy(false)
        }
    }
    return {rematch, busy, failed}
}
