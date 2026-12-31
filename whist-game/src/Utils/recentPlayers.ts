// Players the user has played with, newest first, kept in the browser for now. This file is the only place that knows
// where they live: when the server remembers players (GET /players, game history ticket) only this file changes.

const KEY = 'whist.recentPlayers'
export const KEEP = 12

const read = (): string[] => {
    try {
        const stored = JSON.parse(window.localStorage.getItem(KEY) ?? '[]')
        return Array.isArray(stored) ? stored.filter((n): n is string => typeof n === 'string' && n.trim() !== '') : []
    } catch {
        return [] // blocked storage or damaged text: no recent players, never an error on screen
    }
}

export const getRecentPlayers = async (): Promise<string[]> => read()

/** Remembers the names of a game that has started, in seating order, ahead of the older ones. */
export const rememberPlayers = async (names: string[]): Promise<void> => {
    const fresh = names.map(n => n.trim()).filter(Boolean)
    const taken = new Set(fresh.map(n => n.toLowerCase()))
    const merged = [...fresh, ...read().filter(n => !taken.has(n.toLowerCase()))].slice(0, KEEP)
    try {
        window.localStorage.setItem(KEY, JSON.stringify(merged))
    } catch {
        // storage full or blocked: the game still starts
    }
}
