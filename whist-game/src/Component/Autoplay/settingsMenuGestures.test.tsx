import React from "react";
import {createEvent, fireEvent, render, screen} from "@testing-library/react";
import {useStageGestures} from "./useStageGestures";
import {SettingsMenu} from "../SettingsMenu";

const Stage = ({onTap, onSwipeBack}: { onTap: () => void, onSwipeBack: () => void }) => {
    const gestures = useStageGestures(onTap, onSwipeBack)
    return <div data-testid={'stage'} {...gestures}><span>empty space</span><SettingsMenu/></div>
}

/** jsdom has no PointerEvent: send plain events that carry the position. */
const press = (el: Element, type: 'pointerDown' | 'pointerUp', x: number, y = 0) => {
    const event = createEvent[type](el, {bubbles: true})
    Object.defineProperty(event, 'clientX', {value: x})
    Object.defineProperty(event, 'clientY', {value: y})
    fireEvent(el, event)
}
const tap = (el: Element) => { press(el, 'pointerDown', 5); press(el, 'pointerUp', 5) }
const swipe = (el: Element) => { press(el, 'pointerDown', 200); press(el, 'pointerUp', 20) }

describe('the settings menu inside the Autoplay stage', () => {
    const setup = () => {
        const onTap = jest.fn()
        const onSwipeBack = jest.fn()
        render(<Stage onTap={onTap} onSwipeBack={onSwipeBack}/>)
        fireEvent.click(screen.getByRole('button', {name: 'Settings'}))
        return {onTap, onSwipeBack}
    }

    it('with the menu open, a tap outside only closes it; with it closed, a tap moves the game on', () => {
        const {onTap} = setup()
        // the menu closes on a document pointerdown, as in the browser
        const away = () => { press(screen.getByText('empty space'), 'pointerDown', 5); fireEvent.pointerDown(document.body) }
        away()
        press(screen.getByText('empty space'), 'pointerUp', 5)
        expect(screen.queryByRole('group', {name: 'Settings'})).not.toBeInTheDocument()
        expect(onTap).not.toHaveBeenCalled()
        tap(screen.getByText('empty space'))
        expect(onTap).toHaveBeenCalledTimes(1)
    })

    it('a tap on an option label, the heading or the panel does not move the game on', () => {
        const {onTap} = setup()
        tap(screen.getByText('Dark'))
        tap(screen.getByText('Theme'))
        tap(screen.getByRole('group', {name: 'Settings'}))
        expect(onTap).not.toHaveBeenCalled()
    })

    it('a swipe that starts on the panel does not go back a step', () => {
        const {onSwipeBack} = setup()
        swipe(screen.getByText('Use my device setting'))
        swipe(screen.getByRole('button', {name: 'Settings'}))
        expect(onSwipeBack).not.toHaveBeenCalled()
        // a drag that starts on the panel and ends on the stage is no swipe either
        press(screen.getByText('Dark'), 'pointerDown', 200); press(screen.getByText('empty space'), 'pointerUp', 20)
        expect(onSwipeBack).not.toHaveBeenCalled()
    })
})

describe('the menu closed again', () => {
    it('a swipe on empty space goes back a step', () => {
        const onSwipeBack = jest.fn()
        render(<Stage onTap={jest.fn()} onSwipeBack={onSwipeBack}/>)
        swipe(screen.getByText('empty space'))
        expect(onSwipeBack).toHaveBeenCalledTimes(1)
    })
})
