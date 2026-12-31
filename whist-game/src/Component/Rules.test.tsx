import {fireEvent, render, screen} from "@testing-library/react";
import {MemoryRouter, Route, Routes} from "react-router-dom";
import {Rules} from "./Rules";
import {STEPS} from "./Rules/rulesText";
import React from "react";
import {LanguageProvider, t, useT} from "../i18n";

const title = (i: number) => t(STEPS[i].title)

const renderRules = () => render(
    <MemoryRouter initialEntries={['/rules']}>
        <Routes><Route path="/rules" element={<Rules/>}/><Route path="/setup" element={<p>game setup</p>}/></Routes>
    </MemoryRouter>)

test('starts on the first card with Back leading to the main menu and the progress at 1 of 5', () => {
    renderRules()
    expect(screen.getByRole('heading', {name: title(0)})).toBeTruthy()
    expect(screen.getByRole('link', {name: 'Back'}).getAttribute('href')).toBe('/')
    expect(screen.queryByRole('button', {name: 'Back'})).toBeNull()
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1')
})

test('Next and Back walk the five cards, and the last button is Start a game, which opens game setup', () => {
    renderRules()
    STEPS.slice(1).forEach(step => {
        fireEvent.click(screen.getByRole('button', {name: 'Next'}))
        expect(screen.getByRole('heading', {name: t(step.title)})).toBeTruthy()
    })
    expect(screen.queryByRole('button', {name: 'Next'})).toBeNull()
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('5')
    fireEvent.click(screen.getByRole('button', {name: 'Back'}))
    expect(screen.getByRole('heading', {name: title(3)})).toBeTruthy()
    fireEvent.click(screen.getByRole('button', {name: 'Next'}))
    fireEvent.click(screen.getByRole('link', {name: 'Start a game'}))
    expect(screen.getByText('game setup')).toBeTruthy()
})

test('a step change moves focus to the new heading', () => {
    renderRules()
    fireEvent.click(screen.getByRole('button', {name: 'Next'}))
    expect(document.activeElement).toBe(screen.getByRole('heading', {name: title(1)}))
    fireEvent.click(screen.getByRole('button', {name: 'Back'}))
    expect(document.activeElement).toBe(screen.getByRole('heading', {name: title(0)}))
})

test('shows the confirmed card-play rules, the blocked call and the points, and none of the old partnership text', () => {
    renderRules()
    fireEvent.click(screen.getByRole('button', {name: 'Next'}))
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Cards go from 1 up to 13 and back down to 1')
    fireEvent.click(screen.getByRole('button', {name: 'Next'}))
    expect(screen.getByText('not 1!')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', {name: 'Next'}))
    expect(screen.getByText(/every card is dealt, that round has no trumps/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', {name: 'Next'}))
    expect(screen.getByText('+14')).toBeTruthy()
    expect(screen.getByText('+2')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/partner|honours|Hoyle|Cavendish/i)
})

test('in Greek every card, the chart label and the buttons are in Greek, with no key or English word left', () => {
    const Probe = ({to}: { to: 'en' | 'el' }) => { const {setLanguage} = useT(); React.useEffect(() => setLanguage(to), [setLanguage, to]); return null }
    render(<LanguageProvider><Probe to={'el'}/></LanguageProvider>)
    const {unmount} = render(
        <LanguageProvider>
            <MemoryRouter initialEntries={['/rules']}><Routes><Route path="/rules" element={<Rules/>}/></Routes></MemoryRouter>
        </LanguageProvider>)
    const text = () => document.querySelector('.rules .slide')!.textContent!
    for (let i = 0; i < STEPS.length; i++) {
        expect(screen.getByRole('heading').textContent).toBe(t(STEPS[i].title))
        expect(text()).not.toMatch(/rulesCards|[A-Za-z]{3,}/)
        expect(screen.getByRole('progressbar').getAttribute('aria-label')).toMatch(/^Βήμα \d από 5$/)
        if (i < STEPS.length - 1) fireEvent.click(screen.getByRole('button', {name: 'Επόμενο'}))
    }
    expect(screen.getByRole('link', {name: 'Ξεκίνα παιχνίδι'})).toBeTruthy()
    unmount()
    render(<LanguageProvider><Probe to={'en'}/></LanguageProvider>)
})
