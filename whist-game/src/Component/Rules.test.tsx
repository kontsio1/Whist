import {fireEvent, render, screen} from "@testing-library/react";
import {MemoryRouter, Route, Routes} from "react-router-dom";
import {Rules} from "./Rules";
import {TEXT} from "./Rules/rulesText";

const renderRules = () => render(
    <MemoryRouter initialEntries={['/rules']}>
        <Routes><Route path="/rules" element={<Rules/>}/><Route path="/setup" element={<p>game setup</p>}/></Routes>
    </MemoryRouter>)

test('starts on the first card with Back off and the progress at 1 of 5', () => {
    renderRules()
    expect(screen.getByRole('heading', {name: TEXT.steps[0].title})).toBeTruthy()
    expect((screen.getByRole('button', {name: 'Back'}) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1')
})

test('Next and Back walk the five cards, and the last button is Start a game, which opens game setup', () => {
    renderRules()
    TEXT.steps.slice(1).forEach(step => {
        fireEvent.click(screen.getByRole('button', {name: 'Next'}))
        expect(screen.getByRole('heading', {name: step.title})).toBeTruthy()
    })
    expect(screen.queryByRole('button', {name: 'Next'})).toBeNull()
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('5')
    fireEvent.click(screen.getByRole('button', {name: 'Back'}))
    expect(screen.getByRole('heading', {name: TEXT.steps[3].title})).toBeTruthy()
    fireEvent.click(screen.getByRole('button', {name: 'Next'}))
    fireEvent.click(screen.getByRole('link', {name: 'Start a game'}))
    expect(screen.getByText('game setup')).toBeTruthy()
})

test('a step change moves focus to the new heading', () => {
    renderRules()
    fireEvent.click(screen.getByRole('button', {name: 'Next'}))
    expect(document.activeElement).toBe(screen.getByRole('heading', {name: TEXT.steps[1].title}))
    fireEvent.click(screen.getByRole('button', {name: 'Back'}))
    expect(document.activeElement).toBe(screen.getByRole('heading', {name: TEXT.steps[0].title}))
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
