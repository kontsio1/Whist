import {useCallback, useEffect, useState} from "react";
import {loadCareerGames} from "../../Utils/careerData";
import {GameRows} from "../../Utils/gamesApi";

export type CareerState = { status: 'loading' } | { status: 'error' } | { status: 'ready', games: GameRows[] }

/** Loads every game once for a Statistics screen (the server is asked again with `reload`). */
export const useCareerGames = (): { state: CareerState, reload: () => void } => {
    const [state, setState] = useState<CareerState>({status: 'loading'})
    const [attempt, setAttempt] = useState(0)
    useEffect(() => {
        let alive = true
        setState({status: 'loading'})
        loadCareerGames().then(games => alive && setState({status: 'ready', games}), e => {
            console.log('Could not load the career games', e)
            if (alive) setState({status: 'error'})
        })
        return () => { alive = false }
    }, [attempt])
    const reload = useCallback(() => setAttempt(a => a + 1), [])
    return {state, reload}
}
