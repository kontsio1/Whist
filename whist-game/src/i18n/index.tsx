import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from "react";
import {en, Key} from "./en";
import {el} from "./el";

// The app's wording in two languages. Every visible string lives in en.ts and el.ts and is read through t().
// A message is a text with {name} holes, or {one, other} when it depends on a count (pass `count`).

export type Language = 'en' | 'el'
export type Entry = string | { one: string, other: string }
export type Messages = Record<string, Entry>
export type Params = Record<string, string | number>

export const LANGUAGES: Language[] = ['en', 'el']
export const LANGUAGE_KEY = 'whist.language'
const LOCALE: Record<Language, string> = {en: 'en-GB', el: 'el-GR'}

const isLanguage = (v: unknown): v is Language => v === 'en' || v === 'el'

/** The language a person has not chosen yet: Greek when the browser's first (preferred) language is Greek, otherwise English. */
export const browserLanguage = (browser: readonly string[] = typeof navigator === 'undefined' ? [] : (navigator.languages?.length ? navigator.languages : [navigator.language])): Language =>
    typeof browser[0] === 'string' && browser[0].toLowerCase().split('-')[0] === 'el' ? 'el' : 'en'

export const savedLanguage = (): Language | null => {
    try {
        const v = window.localStorage.getItem(LANGUAGE_KEY)
        return isLanguage(v) ? v : null
    } catch {
        return null // blocked storage
    }
}

export const saveLanguage = (language: Language) => {
    try { window.localStorage.setItem(LANGUAGE_KEY, language) } catch { /* blocked storage: the choice lasts until the page closes */ }
}

/** The saved choice, else the browser's language. */
export const initialLanguage = (): Language => savedLanguage() ?? browserLanguage()

/** The text for `key` in `language`; a key missing there falls back to English, and one missing everywhere shows the key. */
export const translate = (language: Language, key: string, params: Params = {}, dicts: Record<Language, Messages> = {en, el}): string => {
    const entry = dicts[language][key] ?? dicts.en[key]
    if (entry === undefined) return key
    const text = typeof entry === 'string' ? entry
        : new Intl.PluralRules(LOCALE[language]).select(Number(params.count)) === 'one' ? entry.one : entry.other
    return text.replace(/\{(\w+)\}/g, (hole, name) => params[name] === undefined ? hole : String(params[name]))
}

let current: Language = initialLanguage()
export const currentLanguage = () => current

/** The text in the language now chosen. Screens call it through useT() so that they redraw when the language changes. */
export const t = (key: Key, params?: Params): string => translate(current, key, params)

/** 1st, 2nd, 3rd (English) or 1η, 2η, 3η (Greek: the place, a feminine word). */
export const ordinal = (n: number): string => {
    if (current === 'el') return `${n}η`
    const teen = n % 100 >= 11 && n % 100 <= 13
    return `${n}${teen ? 'th' : ({1: 'st', 2: 'nd', 3: 'rd'} as Record<number, string>)[n % 10] ?? 'th'}`
}

/** An anonymised player (the server writes "Former player 17") in the chosen language; any other name as typed. */
export const displayName = (name: string): string => {
    const m = /^former player (\d+)$/i.exec(name.trim())
    return m ? t('player.former', {n: m[1]}) : name
}

/** The month and weekday short names, in the chosen language. */
const EN_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const weekdayShort = (d: Date): string =>
    current === 'en' ? EN_DAYS[d.getDay()] : new Intl.DateTimeFormat(LOCALE[current], {weekday: 'short'}).format(d)
export const monthShort = (d: Date): string =>
    current === 'en' ? EN_MONTHS[d.getMonth()] : new Intl.DateTimeFormat(LOCALE[current], {month: 'short'}).format(d)

/** "Ann", "Ann and Ben", "Ann, Ben and Cy" in the chosen language. */
export const joinList = (names: string[]): string =>
    names.length <= 1 ? names.join('') : t('names.join', {list: names.slice(0, -1).join(', '), last: names[names.length - 1]})

/** A text with **bold** parts, as elements. */
export const rich = (text: string): React.ReactNode =>
    text.split('**').map((part, i) => i % 2 ? <b key={i}>{part}</b> : <React.Fragment key={i}>{part}</React.Fragment>)

/** A whole number or a decimal in the chosen language's style (1,5 in Greek). */
export const formatNumber = (n: number, digits?: number): string =>
    n.toLocaleString(LOCALE[current], digits === undefined ? undefined : {minimumFractionDigits: digits, maximumFractionDigits: digits})

export const locale = () => LOCALE[current]

const apply = (language: Language) => {
    current = language
    if (typeof document !== 'undefined') {
        document.documentElement.lang = language
        document.title = translate(language, 'app.title')
    }
}
apply(current)

interface Ctx { language: Language, setLanguage: (l: Language) => void, t: typeof t }
const LanguageContext = createContext<Ctx>({language: current, setLanguage: () => undefined, t})

export const LanguageProvider = ({children}: { children: React.ReactNode }) => {
    const [language, setState] = useState<Language>(current)
    const setLanguage = useCallback((l: Language) => {
        apply(l)
        saveLanguage(l)
        setState(l)
    }, [])
    useEffect(() => apply(language), [language])
    // Chakra's toast area carries a fixed English label ("Notifications-top"): say it in the chosen language
    useEffect(() => {
        const relabel = () => document.querySelectorAll('[aria-label^="Notifications"], [data-whist-toast]').forEach(e => {
            e.setAttribute('data-whist-toast', '')
            e.setAttribute('aria-label', translate(language, 'toast.region'))
        })
        relabel()
        const watcher = new MutationObserver(relabel)
        watcher.observe(document.body, {childList: true, subtree: true})
        return () => watcher.disconnect()
    }, [language])
    const value = useMemo(() => ({language, setLanguage, t}), [language, setLanguage])
    return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

/** `{t, language, setLanguage}`: a screen that calls this redraws when the language is switched. */
export const useT = () => useContext(LanguageContext)

export type {Key}
