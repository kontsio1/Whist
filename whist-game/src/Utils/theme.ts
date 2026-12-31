import {useEffect, useSyncExternalStore} from "react";
import {loadSettings, SETTINGS_KEY, saveSettings, ThemeChoice} from "./settings";

export type Theme = 'light' | 'dark'

const DARK_QUERY = '(prefers-color-scheme: dark)'
/** The browser colour (address bar on a phone) per theme; light keeps the colour the app always had. */
const BROWSER_COLOR: Record<Theme, string> = {light: '#f7fafc', dark: '#0d0b12'}

/** What is shown: the person's pick, or the device's setting while they have not picked. */
export const resolveTheme = (choice: ThemeChoice, deviceIsDark: boolean): Theme =>
    choice === 'light' || choice === 'dark' ? choice : deviceIsDark ? 'dark' : 'light'

const deviceIsDark = () => typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches

export const savedChoice = (): ThemeChoice => {
    const {theme} = loadSettings()
    return theme === 'light' || theme === 'dark' ? theme : 'system'
}

/** Puts the theme on <html>, where theme.css reads it. (public/index.html does the same before the first paint.) */
export const applyTheme = (theme: Theme) => {
    const root = document.documentElement
    root.setAttribute('data-theme', theme)
    root.style.colorScheme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BROWSER_COLOR[theme])
}

interface State { choice: ThemeChoice, theme: Theme }
/** The pick made in this page. It is kept here as well as saved, so the switch still works when the browser will not
 *  store anything (private mode, full storage); a change from another tab replaces it. */
let picked: ThemeChoice | undefined
const read = (): State => {
    const choice = picked ?? savedChoice()
    return {choice, theme: resolveTheme(choice, deviceIsDark())}
}

let state = read()
const listeners = new Set<() => void>()
let stop: (() => void) | undefined

/** Reads the pick and the device again; true when something changed. */
const sync = () => {
    const next = read()
    if (next.choice === state.choice && next.theme === state.theme) return false
    state = next
    return true
}

/** Tells whoever is listening when the pick or the device changed. */
const refresh = () => {
    if (!sync()) return
    applyTheme(state.theme)
    listeners.forEach(listener => listener())
}

/** While anything listens: follow the device's setting (when no pick is saved) and a pick made in another tab. */
const watch = () => {
    const media = typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : undefined
    const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === SETTINGS_KEY) { picked = undefined; refresh() } }
    media?.addEventListener?.('change', refresh)
    window.addEventListener('storage', onStorage)
    return () => {
        media?.removeEventListener?.('change', refresh)
        window.removeEventListener('storage', onStorage)
    }
}

const subscribe = (listener: () => void) => {
    if (listeners.size === 0) { stop = watch(); refresh() }
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
        if (listeners.size === 0) { stop?.(); stop = undefined }
    }
}

export const setThemeChoice = (choice: ThemeChoice) => {
    picked = choice
    saveSettings({theme: choice === 'system' ? undefined : choice})
    refresh()
}

/** For tests: forget the pick made in this page, as a freshly loaded page would. */
export const forgetPickForTests = () => { picked = undefined; sync() }

export const useTheme = () => {
    const current = useSyncExternalStore(subscribe, () => state)
    useEffect(() => { applyTheme(current.theme) }, [current.theme])
    return {choice: current.choice, theme: current.theme, setChoice: setThemeChoice}
}

/** For the Chakra provider: the theme to start in. */
export const currentTheme = (): Theme => read().theme
