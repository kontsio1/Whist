import {createPlayer, getPlayers, isFormerPlayer, Player} from "./gamesApi";

// The people the server knows, most-played first, for the chips on the setup screen. Every game saved on the server
// adds its players, so there is no copy to keep in the browser. The one thing left here is a hand-over: an earlier
// version of the app kept recent names in the browser, and they are sent to the server once and then forgotten.

const OLD_KEY = 'whist.recentPlayers'

/** How many chips the setup screen offers. */
export const KEEP = 12

const storedNames = (): string[] | null => {
    try {
        const text = window.localStorage.getItem(OLD_KEY)
        if (text === null) return null
        const stored = JSON.parse(text)
        return Array.isArray(stored) ? stored.filter((n): n is string => typeof n === 'string' && n.trim() !== '') : []
    } catch {
        return [] // damaged text, or blocked storage
    }
}

/** Sends the names an earlier version kept in the browser to the server, then removes them. A name the server refuses is
 *  dropped; when the server cannot be reached they stay for the next visit. */
export const moveStoredNames = async (): Promise<void> => {
    const names = storedNames()
    if (names === null) return
    let unreachable = false
    for (const name of [...names].reverse()) { // oldest first
        try {
            await createPlayer(name)
        } catch (e) {
            if ((e as { response?: { status?: number } })?.response?.status !== 400) unreachable = true
        }
    }
    if (unreachable) return
    try {
        window.localStorage.removeItem(OLD_KEY)
    } catch {
        // blocked storage: nothing was kept there that matters
    }
}

/** Everyone the server knows, those who played the most games first (then by name). Anonymised players ("Former player 17")
 *  are left out: they are not somebody to sit down at the table. */
export const getKnownPlayers = async (): Promise<Player[]> => {
    await moveStoredNames()
    const players = await getPlayers()
    return players.filter(p => !isFormerPlayer(p.name)).sort((a, b) => b.gamesPlayed - a.gamesPlayed || a.name.localeCompare(b.name))
}
