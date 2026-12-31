import {PointerEvent, useRef} from "react";
import {SWIPE_BACK} from "./autoplayConfig";

export const SWIPE_DISTANCE = 70
export const TAP_SLOP = 10
// taps on these never move the game on
const INTERACTIVE = 'button, a, input, select, textarea, [data-no-advance]'
// a press that starts on one of these is no gesture at all (not even a swipe back): the settings menu
const NO_GESTURE = '[data-no-gesture]'
// while this is on screen (the open settings panel) a press only closes it, so it is no gesture either
const BLOCKS_GESTURES = '[data-blocks-gestures]'

export type Gesture = 'swipe-back' | 'tap' | 'none'

// A mostly horizontal drag in the swipe-back direction is a swipe back; a short press on empty space is a tap.
export const classifyGesture = (dx: number, dy: number, onInteractive: boolean,
                                swipeBack: 'left' | 'right' = SWIPE_BACK): Gesture => {
    const sign = swipeBack === 'left' ? -1 : 1
    if (Math.sign(dx) === sign && Math.abs(dx) >= SWIPE_DISTANCE && Math.abs(dx) > 1.5 * Math.abs(dy)) return 'swipe-back'
    if (Math.abs(dx) < TAP_SLOP && Math.abs(dy) < TAP_SLOP && !onInteractive) return 'tap'
    return 'none'
}

// One finger (or mouse) on the stage. Buttons keep their own taps.
export const useStageGestures = (onTap: () => void, onSwipeBack: () => void) => {
    const start = useRef<{x: number, y: number, ignore: boolean} | null>(null)

    return {
        onPointerDown: (e: PointerEvent) => {
            // decided where the press starts: the document listener that closes the menu runs after this one
            const target = e.target as HTMLElement
            start.current = {x: e.clientX, y: e.clientY, ignore: !!target.closest(NO_GESTURE) || !!document.querySelector(BLOCKS_GESTURES)}
        },
        onPointerUp: (e: PointerEvent) => {
            const from = start.current
            start.current = null
            if (!from) return
            if (from.ignore) return
            const gesture = classifyGesture(e.clientX - from.x, e.clientY - from.y, !!(e.target as HTMLElement).closest(INTERACTIVE))
            if (gesture === 'swipe-back') onSwipeBack()
            else if (gesture === 'tap') onTap()
        },
        onPointerCancel: () => {
            start.current = null
        }
    }
}
