import React, {useEffect, useLayoutEffect, useRef, useState} from "react";
import {useT} from "../../i18n";
import {useReducedMotion} from "../Autoplay/useReducedMotion";
import {CARDS, CardFrame, deckFrames, LOOP_MS} from "./deckFrames";
import "./Loading.css";

/** A load shorter than this never shows the animation. */
export const SHOW_AFTER_MS = 200

/** Once the animation has appeared it stays until the loop it is in has ended, so it never vanishes mid-loop.
 *  Pass the real "is it loading" flag and render `<Loading/>` while the result is true: it stays true after `loading` ends
 *  until the current 3.4s loop is complete. A load that ended before the 200 ms delay holds nothing. */
export const useMinLoop = (loading: boolean): boolean => {
    // when the animation first drew (null: it has not, because the load is younger than the delay)
    const drawnAt = useRef<number | null>(null)
    const [until, setUntil] = useState<number | null>(null)
    const [was, setWas] = useState(loading)
    // a load that starts while the deck of the one before is still held continues that loop
    const resumed = useRef(false)
    // decided while rendering, so the screen never gets a frame in which the load is over and the animation is gone
    if (was !== loading) {
        setWas(loading)
        if (loading) { resumed.current = until !== null; setUntil(null) }
        else if (drawnAt.current !== null) {
            const elapsed = performance.now() - drawnAt.current
            setUntil(performance.now() + Math.max(1, Math.ceil(elapsed / LOOP_MS)) * LOOP_MS - elapsed)
        }
    }
    useEffect(() => {
        if (!loading) return
        if (resumed.current) { resumed.current = false; return }
        drawnAt.current = null
        const timer = window.setTimeout(() => { drawnAt.current = performance.now() }, SHOW_AFTER_MS)
        return () => window.clearTimeout(timer)
    }, [loading])
    useEffect(() => {
        if (until === null) return
        const timer = window.setTimeout(() => setUntil(null), Math.max(0, until - performance.now()))
        return () => window.clearTimeout(timer)
    }, [until])
    return loading || until !== null
}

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
 *  Mount it while loading and unmount it when `useMinLoop` says so. With `overlay` it covers its parent (which must be
 *  positioned) with a dimmed backdrop and takes every tap, so the screen behind stays visible but cannot be used. It draws nothing for the first 200 ms, so a quick load never flashes it.
 *  The cards move by writing styles straight to the elements, never through React state. */
export const Loading = ({overlay = false}: { overlay?: boolean }) => {
    const [shown, setShown] = useState(false)
    const {t} = useT()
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
        <div className={`wlLoading${overlay ? ' wlOverlay' : ''}${overlay && shown ? ' wlDim' : ''}`} role={'status'} aria-label={t('common.loading')}>
            <span className={'wlSr'}>{t('common.loading')}</span>
            {shown && (
                <div className={'wlStage'} aria-hidden>
                    {Array.from({length: CARDS}, (_, i) => <div key={i} className={'wlCard'} data-testid={'wl-card'} ref={el => { cards.current[i] = el }}/>)}
                </div>
            )}
        </div>
    )
}
