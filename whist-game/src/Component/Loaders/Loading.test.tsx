import React from "react";
import {act, fireEvent, render, screen} from "@testing-library/react";
import {Loading, SHOW_AFTER_MS} from "./Loading";
import {LanguageProvider, useT} from "../../i18n";
import {CARDS, deckFrames, SUITS} from "./deckFrames";

const cardsOf = () => screen.queryAllByTestId('wl-card')

describe('Loading', () => {
    const original = window.matchMedia
    beforeEach(() => { jest.useFakeTimers(); window.matchMedia = original })
    afterEach(() => { jest.useRealTimers(); window.matchMedia = original })

    it('is a labelled status that draws nothing until the delay has passed', () => {
        render(<Loading/>)
        expect(screen.getByRole('status', {name: 'Loading…'})).toHaveTextContent('Loading…')
        expect(cardsOf()).toHaveLength(0)
        act(() => { jest.advanceTimersByTime(SHOW_AFTER_MS - 1) })
        expect(cardsOf()).toHaveLength(0)
        act(() => { jest.advanceTimersByTime(1) })
        expect(cardsOf()).toHaveLength(CARDS)
    })

    it('shows no animation at all when the load ends before the delay', () => {
        const {unmount} = render(<Loading/>)
        act(() => { jest.advanceTimersByTime(SHOW_AFTER_MS - 50) })
        unmount()
        act(() => { jest.advanceTimersByTime(1000) })
        expect(screen.queryByTestId('wl-card')).toBeNull()
    })

    it('goes at once when the load ends mid-loop and stops its frame loop', () => {
        const cancel = jest.spyOn(window, 'cancelAnimationFrame')
        const {unmount} = render(<Loading/>)
        act(() => { jest.advanceTimersByTime(SHOW_AFTER_MS + 500) })
        expect(cardsOf()).toHaveLength(CARDS)
        unmount()
        expect(screen.queryByRole('status')).toBeNull()
        expect(cancel).toHaveBeenCalled()
    })

    it('moves nothing under reduced motion: a still, squared deck', () => {
        window.matchMedia = (() => ({matches: true, addEventListener: () => undefined, removeEventListener: () => undefined})) as never
        const raf = jest.spyOn(window, 'requestAnimationFrame')
        render(<Loading/>)
        act(() => { jest.advanceTimersByTime(SHOW_AFTER_MS + 2000) })
        expect(raf).not.toHaveBeenCalled()
        expect((cardsOf()[0] as HTMLElement).style.transform).toContain('translate(0px,0px) rotate(0deg)')
    })
})

describe('deckFrames', () => {
    it('starts squared: every card on the pile, none showing a face', () => {
        const frames = deckFrames(0, 0)
        expect(frames).toHaveLength(CARDS)
        frames.forEach(f => expect(f).toMatchObject({x: 0, rotate: 0, lift: 0, scaleX: 1, suit: null}))
        frames.forEach((f, i) => expect(f.y).toBeCloseTo(-i * 1.3))
    })

    it('turns the top card to a suit at the reveal, in the order spade, heart, club, diamond (red on 2nd and 4th)', () => {
        SUITS.forEach((suit, loop) => {
            const top = deckFrames(.9, loop)[CARDS - 1]
            expect(top.suit).toBe(suit)
            expect(top.red).toBe(loop % 2 === 1)
            expect(deckFrames(.9, loop).slice(0, -1).every(f => f.suit === null)).toBe(true)
        })
        expect(deckFrames(.9, 4)[CARDS - 1].suit).toBe(SUITS[0])
    })

    it('shows the back again before the loop restarts', () => {
        expect(deckFrames(.999, 0)[CARDS - 1].suit).toBeNull()
    })
})

describe('Loading in Greek', () => {
    afterEach(() => { window.localStorage.clear() })
    it('announces Φόρτωση… once Greek is chosen', () => {
        const Page = () => { const {setLanguage} = useT(); return <><button onClick={() => setLanguage('el')}>greek</button><Loading/></> }
        render(<LanguageProvider><Page/></LanguageProvider>)
        expect(screen.getByRole('status')).toHaveTextContent('Loading…')
        fireEvent.click(screen.getByText('greek'))
        expect(screen.getByRole('status', {name: 'Φόρτωση…'})).toHaveTextContent('Φόρτωση…')
    })
})
