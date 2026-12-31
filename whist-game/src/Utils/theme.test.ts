import {act, renderHook} from "@testing-library/react";
import {loadSettings, saveSettings, SETTINGS_KEY} from "./settings";
import {applyTheme, forgetPickForTests, resolveTheme, savedChoice, setThemeChoice, useTheme} from "./theme";

/** A device whose light or dark setting can be flipped while the page is open. */
const device = (() => {
    let dark = false
    const listeners = new Set<() => void>()
    return {
        install() {
            window.matchMedia = ((query: string) => ({
                get matches() { return dark && query.includes('dark') },
                media: query,
                addEventListener: (_: string, fn: () => void) => listeners.add(fn),
                removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
            })) as unknown as typeof window.matchMedia
        },
        set(value: boolean) { dark = value; listeners.forEach(fn => fn()) },
    }
})()

beforeEach(() => {
    window.localStorage.clear()
    forgetPickForTests()
    device.set(false)
    device.install()
    document.documentElement.removeAttribute('data-theme')
})

describe('the saved settings', () => {
    it('start empty, and a broken value reads as empty', () => {
        expect(loadSettings()).toEqual({})
        window.localStorage.setItem(SETTINGS_KEY, '{not json')
        expect(loadSettings()).toEqual({})
        window.localStorage.setItem(SETTINGS_KEY, '[1]')
        expect(loadSettings()).toEqual({})
    })

    it('keep what is already there when one thing changes, and drop a field set to undefined', () => {
        window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({theme: 'dark', other: 'kept'}))
        saveSettings({theme: 'light'})
        expect(JSON.parse(window.localStorage.getItem(SETTINGS_KEY)!)).toEqual({theme: 'light', other: 'kept'})
        saveSettings({theme: undefined})
        expect(JSON.parse(window.localStorage.getItem(SETTINGS_KEY)!)).toEqual({other: 'kept'})
    })

    it('do not throw when the browser refuses to store them', () => {
        const refuse = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
        try {
            expect(() => saveSettings({theme: 'dark'})).not.toThrow()
        } finally {
            refuse.mockRestore()
        }
    })
})

describe('which theme is shown', () => {
    it('is the pick when there is one, and the device setting when there is not', () => {
        expect(resolveTheme('light', true)).toBe('light')
        expect(resolveTheme('dark', false)).toBe('dark')
        expect(resolveTheme('system', true)).toBe('dark')
        expect(resolveTheme('system', false)).toBe('light')
    })

    it('treats a saved value it does not know as no pick', () => {
        window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({theme: 'sepia'}))
        expect(savedChoice()).toBe('system')
    })
})

describe('the theme in the page', () => {
    it('first follows a dark device, and a light one', () => {
        device.set(true)
        const dark = renderHook(() => useTheme())
        expect(dark.result.current).toMatchObject({choice: 'system', theme: 'dark'})
        dark.unmount()
        device.set(false)
        const light = renderHook(() => useTheme())
        expect(light.result.current).toMatchObject({choice: 'system', theme: 'light'})
    })

    it('changes at once when a pick is made, and the pick is saved', () => {
        const {result} = renderHook(() => useTheme())
        act(() => result.current.setChoice('dark'))
        expect(result.current).toMatchObject({choice: 'dark', theme: 'dark'})
        expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
        expect(loadSettings().theme).toBe('dark')
    })

    it('survives a reload: a new page starts from the saved pick, whatever the device says', () => {
        setThemeChoice('light')
        device.set(true)
        const {result} = renderHook(() => useTheme())
        expect(result.current).toMatchObject({choice: 'light', theme: 'light'})
    })

    it('goes back to following the device with "system", and keeps following it after that', () => {
        const {result} = renderHook(() => useTheme())
        act(() => result.current.setChoice('dark'))
        device.set(false)
        expect(result.current.theme).toBe('dark')
        act(() => result.current.setChoice('system'))
        expect(result.current).toMatchObject({choice: 'system', theme: 'light'})
        expect(loadSettings().theme).toBeUndefined()
        act(() => device.set(true))
        expect(result.current.theme).toBe('dark')
        expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    })

    it('ignores the device while a pick is saved', () => {
        const {result} = renderHook(() => useTheme())
        act(() => result.current.setChoice('light'))
        act(() => device.set(true))
        expect(result.current.theme).toBe('light')
    })

    it('follows a pick made in another tab', () => {
        const {result} = renderHook(() => useTheme())
        act(() => {
            saveSettings({theme: 'dark'})
            window.dispatchEvent(new StorageEvent('storage', {key: SETTINGS_KEY}))
        })
        expect(result.current).toMatchObject({choice: 'dark', theme: 'dark'})
    })

    it('sets the browser colour with the theme', () => {
        document.head.innerHTML = '<meta name="theme-color" content="#f7fafc">'
        applyTheme('dark')
        expect(document.querySelector('meta[name="theme-color"]')!.getAttribute('content')).toBe('#0d0b12')
        applyTheme('light')
        expect(document.querySelector('meta[name="theme-color"]')!.getAttribute('content')).toBe('#f7fafc')
    })
})

describe('when the browser will not store anything', () => {
    it('still switches the theme, and keeps it while the page is open', () => {
        const spy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
        try {
            const {result} = renderHook(() => useTheme())
            expect(result.current.theme).toBe('light')
            act(() => result.current.setChoice('dark'))
            expect(result.current.choice).toBe('dark')
            expect(result.current.theme).toBe('dark')
            expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
            act(() => result.current.setChoice('system'))
            expect(result.current.choice).toBe('system')
            expect(document.documentElement.getAttribute('data-theme')).toBe('light')
        } finally {
            spy.mockRestore()
        }
    })
})
