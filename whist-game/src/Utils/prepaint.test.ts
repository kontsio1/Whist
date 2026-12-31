import fs from "fs";
import path from "path";

/** The small script in public/index.html that sets the theme before the first paint. It repeats the rule of
 *  resolveTheme in Utils/theme.ts, so it is run here for real. */
const script = (() => {
    const html = fs.readFileSync(path.join(__dirname, '../../public/index.html'), 'utf8')
    const match = html.match(/<script>([\s\S]*?)<\/script>/)
    if (!match) throw new Error('the pre-paint script is missing from public/index.html')
    return match[1]
})()

const runWith = (saved: string | null, deviceDark: boolean) => {
    document.head.innerHTML = '<meta name="theme-color" content="#f7fafc">'
    document.documentElement.removeAttribute('data-theme')
    document.documentElement.style.colorScheme = ''
    window.localStorage.clear()
    if (saved !== null) window.localStorage.setItem('whist.settings', saved)
    window.matchMedia = ((query: string) => ({matches: deviceDark && query.includes('dark'), media: query})) as unknown as typeof window.matchMedia
    // eslint-disable-next-line no-new-func
    new Function(script)()
    return {
        theme: document.documentElement.getAttribute('data-theme'),
        scheme: document.documentElement.style.colorScheme,
        browserColor: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    }
}

describe('the pre-paint theme script', () => {
    it('follows the device on a first visit', () => {
        expect(runWith(null, true)).toEqual({theme: 'dark', scheme: 'dark', browserColor: '#0d0b12'})
        expect(runWith(null, false)).toEqual({theme: 'light', scheme: 'light', browserColor: '#f7fafc'})
    })

    it('uses the saved pick over the device', () => {
        expect(runWith('{"theme":"light"}', true).theme).toBe('light')
        expect(runWith('{"theme":"dark"}', false).theme).toBe('dark')
    })

    it('follows the device when the saved value is empty, unknown or broken', () => {
        expect(runWith('{}', true).theme).toBe('dark')
        expect(runWith('{"theme":"purple"}', false).theme).toBe('light')
        expect(runWith('not json', true).theme).toBe('dark')
    })

    it('still sets a theme when storage cannot be read', () => {
        const spy = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
        try {
            expect(runWith(null, true).theme).toBe('dark')
        } finally {
            spy.mockRestore()
        }
    })
})
