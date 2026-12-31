import {useEffect, useState} from "react";

// The server works the scores out a moment after the last trick. If they never arrive (it can fail while
// updating them), stop waiting after a while so the screen can offer a way out instead of spinning forever.
export const SCORES_WAIT_MS = 15000

export const useScoresTimeout = (pending: boolean, ms = SCORES_WAIT_MS) => {
    const [timedOut, setTimedOut] = useState(false)
    const [attempt, setAttempt] = useState(0)
    useEffect(() => {
        if (!pending) {
            setTimedOut(false)
            return
        }
        const timer = setTimeout(() => setTimedOut(true), ms)
        return () => clearTimeout(timer)
    }, [pending, attempt, ms])
    return {timedOut, retry: () => { setTimedOut(false); setAttempt((a) => a + 1) }}
}
