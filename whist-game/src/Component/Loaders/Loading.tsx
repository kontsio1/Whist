import React, {useEffect, useLayoutEffect, useRef, useState} from "react";
import {useReducedMotion} from "../Autoplay/useReducedMotion";
import {CARDS, CardFrame, deckFrames, LOOP_MS} from "./deckFrames";
import "./Loading.css";

/** The one place the loader's accessible name lives (it is translated from here). */
export const LOADING_LABEL = 'Loading'
/** A load shorter than this never shows the animation. */
export const SHOW_AFTER_MS = 200

const place = (el: HTMLElement, c: CardFrame) => {
    const grow = 1 + c.lift / 260
    el.style.transform = `translate(${c.x}px,${c.y - c.lift * .6}px) rotate(${c.rotate}deg) scale(${c.scaleX * grow},${grow})`
    el.style.boxShadow = `0 ${2 + c.lift / 3}px ${5 + c.lift / 3}px #0007`
    el.style.zIndex = String(c.z)
    const text = c.suit ? c.suit + '\uFE0E' : ''
    if (el.textContent !== text) el.textContent = text
    el.classList.toggle('face', c.suit !== null)
    el.classList.toggle('red', c.red)
}

/** Shown while a whole screen or list waits for its data: a deck of cards is cut, shuffled, squared, spun and its top card turned.
 *  Mount it while loading and unmount it when the data is there. It draws nothing for the first 200 ms, so a quick load never flashes it.
 *  The cards move by writing styles straight to the elements, never through React state. */
export const Loading = () => {
    const [shown, setShown] = useState(false)
    const reduced = useReducedMotion()
    const cards = useRef<(HTMLDivElement | null)[]>([])

    useEffect(() => {
        const timer = window.setTimeout(() => setShown(true), SHOW_AFTER_MS)
        return () => window.clearTimeout(timer)
    }, [])

    useLayoutEffect(() => {
        if (!shown) return
        const draw = (t: number, loop: number) => deckFrames(t, loop).forEach((c, i) => cards.current[i] && place(cards.current[i]!, c))
        if (reduced) { draw(0, 0); return }
        const start = performance.now()
        let frame = requestAnimationFrame(function tick(now) {
            const v = Math.max(0, now - start) / LOOP_MS
            draw(v % 1, Math.floor(v))
            frame = requestAnimationFrame(tick)
        })
        return () => cancelAnimationFrame(frame)
    }, [shown, reduced])

    return (
        <div className={'wlLoading'} role={'status'} aria-label={LOADING_LABEL}>
            <span className={'wlSr'}>{LOADING_LABEL}</span>
            {shown && (
                <div className={'wlStage'} aria-hidden>
                    {Array.from({length: CARDS}, (_, i) => <div key={i} className={'wlCard'} data-testid={'wl-card'} ref={el => { cards.current[i] = el }}/>)}
                </div>
            )}
        </div>
    )
}
