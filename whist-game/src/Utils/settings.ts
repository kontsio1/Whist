// The person's saved settings, kept in this browser only (no server, no account). One small JSON object under one key, so
// a new setting (the language, later) is one more optional field here and nothing else changes.
const KEY = 'whist.settings'

export type ThemeChoice = 'light' | 'dark' | 'system'

export interface Settings {
    /** Absent means "follow the device". */
    theme?: 'light' | 'dark'
}

export const loadSettings = (): Settings => {
    try {
        const value = JSON.parse(window.localStorage.getItem(KEY) ?? '{}')
        return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
    } catch {
        return {}
    }
}

/** Merges the changes into what is saved; a field set to undefined is removed. Storage that is full or blocked is ignored. */
export const saveSettings = (changes: { [K in keyof Settings]?: Settings[K] | undefined }) => {
    const next: Record<string, unknown> = {...loadSettings(), ...changes}
    for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
    try {
        window.localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
        /* nothing is saved; the caller keeps the choice in memory (see Utils/theme.ts) */
    }
}

export const SETTINGS_KEY = KEY
