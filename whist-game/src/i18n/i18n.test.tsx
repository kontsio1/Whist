import React from "react";
import {fireEvent, render, screen} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {en} from "./en";
import {el} from "./el";
import {
    browserLanguage, currentLanguage, displayName, formatNumber, initialLanguage, joinList, LANGUAGE_KEY, LanguageProvider, ordinal, savedLanguage,
    t, translate, useT
} from "./index";
import {SettingsMenu} from "../Component/SettingsMenu";
import {gameDate} from "../Component/History/format";
import {dateText, progressText, resultText} from "../Utils/pastGames";
import {leadText, winnerText} from "../Utils/savedGame";

afterEach(() => {
    window.localStorage.clear()
})

const setLanguageNow = (language: 'en' | 'el') => {
    const Probe = () => { const {setLanguage} = useT(); React.useEffect(() => setLanguage(language), [setLanguage]); return null }
    render(<LanguageProvider><Probe/></LanguageProvider>)
}

describe('the language of a first visit', () => {
    test('is Greek when the browser lists Greek, otherwise English', () => {
        expect(browserLanguage(['el-GR', 'en'])).toBe('el')
        expect(browserLanguage(['en-GB', 'el'])).toBe('en') // only the preferred (first) language counts
        expect(browserLanguage(['EL'])).toBe('el')
        expect(browserLanguage(['en-US'])).toBe('en')
        expect(browserLanguage(['de', 'fr'])).toBe('en')
        expect(browserLanguage([])).toBe('en')
    })

    test('a saved choice wins over the browser, and a damaged one is ignored', () => {
        expect(initialLanguage()).toBe('en') // jsdom reports en-US
        window.localStorage.setItem(LANGUAGE_KEY, 'el')
        expect(savedLanguage()).toBe('el')
        expect(initialLanguage()).toBe('el')
        window.localStorage.setItem(LANGUAGE_KEY, 'fr')
        expect(savedLanguage()).toBeNull()
    })
})

describe('the switch (a row in the settings menu)', () => {
    beforeEach(() => {
        window.matchMedia = ((query: string) => ({matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined})) as unknown as typeof window.matchMedia
    })
    const open = () => fireEvent.click(screen.getByRole('button', {name: /Settings|Ρυθμίσεις/}))
    const Page = () => { const {t: tt} = useT(); return <p>{tt('home.newGame')}</p> }
    const renderMenu = (path = '/') => render(<MemoryRouter initialEntries={[path]}><LanguageProvider><SettingsMenu/><Page/></LanguageProvider></MemoryRouter>)

    test('the menu has a language row next to the theme row, on every screen', () => {
        renderMenu('/game/3')
        open()
        expect(screen.getByRole('radio', {name: 'English'})).toBeChecked()
        expect(screen.getByRole('radio', {name: 'Ελληνικά'})).not.toBeChecked()
        expect(screen.getByRole('radio', {name: 'Light'})).toBeTruthy()
    })

    test('changes the wording, <html lang> and the menu itself, and remembers the choice', () => {
        renderMenu()
        expect(screen.getByText('New game')).toBeTruthy()
        open()
        fireEvent.click(screen.getByRole('radio', {name: 'Ελληνικά'}))
        expect(screen.getByText('Νέο παιχνίδι')).toBeTruthy()
        expect(document.documentElement.lang).toBe('el')
        expect(document.title).toBe('Whist')
        expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe('el')
        expect(screen.getByRole('radio', {name: 'Ελληνικά'})).toBeChecked()
        expect(screen.getByRole('radio', {name: 'Σκούρο'})).toBeTruthy() // the theme row is in Greek too
        expect(screen.getByRole('group', {name: 'Ρυθμίσεις'})).toBeTruthy()
        fireEvent.click(screen.getByRole('radio', {name: 'English'}))
        expect(screen.getByText('New game')).toBeTruthy()
        expect(document.documentElement.lang).toBe('en')
        expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe('en')
    })

    test('the language and the theme are chosen and kept independently', () => {
        renderMenu()
        open()
        fireEvent.click(screen.getByRole('radio', {name: 'Ελληνικά'}))
        fireEvent.click(screen.getByRole('radio', {name: 'Σκούρο'}))
        expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe('el')
        expect(JSON.stringify(window.localStorage)).toContain('dark')
        fireEvent.click(screen.getByRole('radio', {name: 'English'}))
        expect(screen.getByRole('radio', {name: 'Dark'})).toBeChecked() // the theme did not move
    })
})

describe('t()', () => {
    test('plurals for 0, 1, 2 and 5 in English and Greek', () => {
        const cases: [number, string, string][] = [
            [0, '0 rounds', '0 γύροι'], [1, '1 round', '1 γύρος'], [2, '2 rounds', '2 γύροι'], [5, '5 rounds', '5 γύροι'],
        ]
        cases.forEach(([n, english, greek]) => {
            expect(translate('en', 'unit.rounds', {count: n})).toBe(english)
            expect(translate('el', 'unit.rounds', {count: n})).toBe(greek)
        })
        expect(translate('en', 'saved.won', {count: 1, who: 'Ann', points: 5})).toBe('Ann won with 5')
        expect(translate('en', 'saved.won', {count: 2, who: 'Ann and Ben', points: 5})).toBe('Ann and Ben tied with 5')
        expect(translate('el', 'saved.won', {count: 1, who: 'Ann', points: 5})).toBe('Νικητής: Ann με 5')
        expect(translate('el', 'saved.won', {count: 2, who: 'Ann και Ben', points: 5})).toBe('Ισοπαλία: Ann και Ben με 5')
    })

    test('a key missing in Greek falls back to English, and one missing everywhere shows the key', () => {
        const dicts = {en: {a: 'Hello {name}', b: 'Only English'}, el: {a: 'Γεια {name}'}}
        expect(translate('el', 'a', {name: 'Ann'}, dicts)).toBe('Γεια Ann')
        expect(translate('el', 'b', {}, dicts)).toBe('Only English')
        expect(translate('el', 'nothing', {}, dicts)).toBe('nothing')
        expect(translate('en', 'a', {}, dicts)).toBe('Hello {name}') // a hole with no value stays visible
    })

    test('the Greek list has every English key, with the same holes', () => {
        expect(Object.keys(el).sort()).toEqual(Object.keys(en).sort())
        const holes = (v: unknown) => JSON.stringify(v).match(/\{\w+\}/g)?.sort().filter((h, i, a) => a.indexOf(h) === i).join('')
        Object.keys(en).forEach(k => {
            const e = (en as Record<string, unknown>)[k], g = (el as Record<string, unknown>)[k]
            expect(typeof g).toBe(typeof e)
            // a Greek text may drop {count} (it is only there to choose the form), never invent a hole
            const eh = holes(e) ?? '', gh = holes(g) ?? ''
            gh.match(/\{\w+\}/g)?.forEach(h => expect(eh).toContain(h))
        })
    })

    test('no Greek text is left in English words (the Rules page names its sources in Latin letters)', () => {
        Object.entries(el).forEach(([key, value]) => {
            if (key === 'app.title' || key.startsWith('rulesPage')) return
            const text = (typeof value === 'string' ? value : `${value.one} ${value.other}`).replace(/\{\w+\}/g, '')
            expect({key, english: text.match(/[A-Za-z]{3,}/g) ?? []}).toEqual({key, english: []})
        })
    })

    test('numbers, ordinals, names and dates follow the language', () => {
        expect(currentLanguage()).toBe('en')
        expect(formatNumber(1.5, 2)).toBe('1.50')
        expect(ordinal(1) + ordinal(2) + ordinal(3) + ordinal(4) + ordinal(11) + ordinal(22)).toBe('1st2nd3rd4th11th22nd')
        expect(joinList(['Ann'])).toBe('Ann')
        expect(joinList(['Ann', 'Ben', 'Cy'])).toBe('Ann, Ben and Cy')
        expect(displayName('Former player 17')).toBe('Former player 17')
        expect(displayName('Σοφία')).toBe('Σοφία')
        setLanguageNow('el')
        expect(currentLanguage()).toBe('el')
        expect(formatNumber(1.5, 2)).toBe('1,50')
        expect(ordinal(3)).toBe('3η')
        expect(joinList(['Ann', 'Ben', 'Cy'])).toBe('Ann, Ben και Cy')
        expect(displayName('Former player 17')).toBe('Πρώην παίκτης 17')
        expect(displayName('ΣΟΦΙΑ')).toBe('ΣΟΦΙΑ') // names stay as typed
        expect(t('home.newGame')).toBe('Νέο παιχνίδι')
        const now = new Date(2026, 11, 31, 12, 0)
        expect(gameDate(new Date(2026, 11, 31, 19, 40).toISOString(), now)).toBe('Σήμερα, 19:40')
        expect(dateText(new Date(2026, 11, 30, 19, 40).toISOString(), now)).toBe('Χθες, 19:40')
        expect(dateText(new Date(2025, 4, 3, 8, 5).toISOString(), now)).toMatch(/^3 Μαΐ 2025$|^3 Μάι 2025$/)
        expect(progressText({status: 'finished', roundsPlayed: 25, totalRounds: 25})).toBe('25 γύροι')
        expect(progressText({status: 'in_progress', roundsPlayed: 6, totalRounds: 25})).toBe('γύρος 7 από 25')
        expect(resultText('finished', [{name: 'Ann', totalScore: 5}, {name: 'Ben', totalScore: 5}])?.text).toBe('Νικητές: Ann και Ben')
        expect(leadText({leaders: ['Ann'], topTotal: 12} as never)).toBe('Προηγείται: Ann με 12')
        expect(winnerText({leaders: ['Ann', 'Ben', 'Cy'], topTotal: 12} as never)).toBe('Ισοπαλία: 3 παίκτες με 12')
        setLanguageNow('en')
        expect(currentLanguage()).toBe('en')
    })
})
