import React from "react";
import {fireEvent, render, screen} from "@testing-library/react";
import {SettingsMenu} from "./SettingsMenu";
import {loadSettings} from "../Utils/settings";

let deviceDark = false
beforeEach(() => {
    window.localStorage.clear()
    deviceDark = false
    window.matchMedia = ((query: string) => ({
        matches: deviceDark && query.includes('dark'), media: query,
        addEventListener: () => undefined, removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia
})

const open = () => fireEvent.click(screen.getByRole('button', {name: 'Settings'}))

describe('the settings menu', () => {
    it('is closed until the button is pressed, and says so to a screen reader', () => {
        render(<SettingsMenu/>)
        const button = screen.getByRole('button', {name: 'Settings'})
        expect(button).toHaveAttribute('aria-expanded', 'false')
        expect(screen.queryByRole('group', {name: 'Settings'})).not.toBeInTheDocument()
        fireEvent.click(button)
        expect(button).toHaveAttribute('aria-expanded', 'true')
        expect(screen.getByRole('group', {name: 'Settings'})).toBeInTheDocument()
    })

    it('offers Light, Dark and the device setting, with the device setting chosen until a pick is made', () => {
        render(<SettingsMenu/>)
        open()
        expect(screen.getAllByRole('radio').map(r => (r as HTMLInputElement).value)).toEqual(['light', 'dark', 'system', 'en', 'el']) // the theme row, then the language row
        expect(screen.getByRole('radio', {name: 'Use my device setting'})).toBeChecked()
        expect(screen.getByRole('radio', {name: 'Light'})).not.toBeChecked()
    })

    it('changes the theme at once when Dark is picked, and remembers it', () => {
        render(<SettingsMenu/>)
        open()
        fireEvent.click(screen.getByRole('radio', {name: 'Dark'}))
        expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
        expect(screen.getByRole('radio', {name: 'Dark'})).toBeChecked()
        expect(loadSettings().theme).toBe('dark')
    })

    it('shows a saved pick when it is opened in a new page', () => {
        window.localStorage.setItem('whist.settings', JSON.stringify({theme: 'dark'}))
        render(<SettingsMenu/>)
        open()
        expect(screen.getByRole('radio', {name: 'Dark'})).toBeChecked()
    })

    it('goes back to following the device with "Use my device setting"', () => {
        deviceDark = true
        window.localStorage.setItem('whist.settings', JSON.stringify({theme: 'light'}))
        render(<SettingsMenu/>)
        open()
        fireEvent.click(screen.getByRole('radio', {name: 'Use my device setting'}))
        expect(loadSettings().theme).toBeUndefined()
        expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    })

    it('closes with Escape and gives the focus back to the button', () => {
        render(<SettingsMenu/>)
        open()
        fireEvent.keyDown(document, {key: 'Escape'})
        expect(screen.queryByRole('group', {name: 'Settings'})).not.toBeInTheDocument()
        expect(screen.getByRole('button', {name: 'Settings'})).toHaveFocus()
    })

    it('closes when something else is pressed', () => {
        render(<div><SettingsMenu/><p>elsewhere</p></div>)
        open()
        fireEvent.pointerDown(screen.getByText('elsewhere'))
        expect(screen.queryByRole('group', {name: 'Settings'})).not.toBeInTheDocument()
    })

    it('keeps one row per setting: the theme, then the language', () => {
        render(<SettingsMenu/>)
        open()
        const rows = screen.getByRole('group', {name: 'Settings'}).querySelectorAll('fieldset')
        expect(rows).toHaveLength(2)
        expect(rows[0].querySelector('legend')).toHaveTextContent('Theme')
        expect(rows[1].querySelector('legend')).toHaveTextContent('Language')
    })
})
