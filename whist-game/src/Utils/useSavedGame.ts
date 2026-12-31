import {useCallback, useEffect, useState} from "react";
import {loadSavedGame, SavedGame} from "./savedGame";

export type SavedGameState =
    { status: 'loading' } | { status: 'error' } | { status: 'ready', game: SavedGame | null }

/** The saved game for the start screen: loading, the server could not be reached, or ready (game is null when none). */
export const useSavedGame = (): { state: SavedGameState, reload: () => void } => {
    const [state, setState] = useState<SavedGameState>({status: 'loading'})
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        let cancelled = false
        setState({status: 'loading'})
        loadSavedGame()
            .then(game => !cancelled && setState({status: 'ready', game}))
            .catch(e => {
                console.log('Could not load the saved game', e)
                if (!cancelled) setState({status: 'error'})
            })
        return () => { cancelled = true }
    }, [attempt])

    const reload = useCallback(() => setAttempt(a => a + 1), [])
    return {state, reload}
}
