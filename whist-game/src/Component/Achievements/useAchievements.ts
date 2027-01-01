import {useEffect, useMemo, useRef, useState} from "react";
import {endMedals, gameMedals, MedalEvent, newMedals} from "../../Utils/achievements";
import {loadCareerGames} from "../../Utils/careerData";
import {GameRows} from "../../Utils/gamesApi";

const PLAYED_KEY = 'whist.achievements.played' // session: the games played on this device since the tab opened
const SHOWN_KEY = 'whist.achievements.shown'   // the games whose end-of-game medals have been shown

const read = (key: string, store: () => Storage): number[] => {
    try { return JSON.parse(store().getItem(key) ?? '[]') } catch { return [] }
}
const add = (key: string, store: () => Storage, id: number) => {
    try { store().setItem(key, JSON.stringify([...read(key, store).filter((g) => g !== id), id].slice(-50))) } catch { /* blocked storage */ }
}
const session = () => window.sessionStorage
const local = () => window.localStorage
export const markPlayed = (gameId: number) => add(PLAYED_KEY, session, gameId)

/** The medals the game being played has earned since the screen opened (so a reload or a resume does not repeat the
 *  ones already earned), as they stand now: they follow the table, so a correction or a rolled-back save takes one away. */
export const useGameMedals = (rows: GameRows | undefined): MedalEvent[] => {
    const start = useRef<GameRows>()       // the game as it was when the screen first had it
    const [history, setHistory] = useState<{ gameId: number, games: GameRows[] } | null>(null)
    const gameId = rows?.gameId
    if (rows && start.current?.gameId !== rows.gameId) start.current = rows
    // a game opened while it is being played; it stays one when its last trick finishes it (its last round still pops up)
    const playing = start.current?.status === 'in_progress' && start.current.gameId === gameId

    useEffect(() => {
        if (gameId === undefined || !playing) return
        markPlayed(gameId)
        let cancelled = false
        loadCareerGames().then((games) => { if (!cancelled) setHistory({gameId, games: games.filter((g) => g.gameId !== gameId)}) })
            .catch((error) => console.error(error)) // no history, no popups; the table is not affected
        return () => { cancelled = true }
    }, [gameId, playing])

    return useMemo(() => {
        if (!rows || !playing || !start.current || history?.gameId !== rows.gameId) return []
        return gameMedals(newMedals([...history.games, start.current], [...history.games, rows]))
    }, [rows, playing, history])
}

/** The medals only known at the end (Champion, Comeback kid, Wooden spoon, Regular) of a game that was played here, once. */
export const useEndMedals = (gameId: number | null, finished: boolean): MedalEvent[] => {
    const [events, setEvents] = useState<MedalEvent[]>([])
    useEffect(() => {
        if (gameId === null || !finished || !read(PLAYED_KEY, session).includes(gameId) || read(SHOWN_KEY, local).includes(gameId)) return
        let cancelled = false
        loadCareerGames().then((games) => {
            if (cancelled) return
            const game = games.find((g) => g.gameId === gameId)
            if (!game || game.status !== 'finished') return
            add(SHOWN_KEY, local, gameId)
            setEvents(endMedals(newMedals(games.filter((g) => g.gameId !== gameId), games)))
        }).catch((error) => console.error(error))
        return () => { cancelled = true }
    }, [gameId, finished])
    return events
}
