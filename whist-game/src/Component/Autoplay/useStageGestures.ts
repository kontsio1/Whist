import {PointerEvent, useRef} from "react";
import {SWIPE_BACK} from "./autoplayConfig";

const SWIPE_DISTANCE = 70
const TAP_SLOP = 10
// taps on these never move the game on
const INTERACTIVE = 'button, a, input, select, textarea, [data-no-advance]'

// One finger (or mouse) on the stage: a short press on empty space is a tap (onTap), a mostly horizontal
// drag in the SWIPE_BACK direction is a swipe back. Buttons keep their own taps.
export const useStageGestures = (onTap: () => void, onSwipeBack: () => void) => {
    const start = useRef<{x: number, y: number} | null>(null)
    const sign = SWIPE_BACK === 'left' ? -1 : 1

    return {
        onPointerDown: (e: PointerEvent) => {
            start.current = {x: e.clientX, y: e.clientY}
        },
        onPointerUp: (e: PointerEvent) => {
            const from = start.current
            start.current = null
            if (!from) return
            const dx = e.clientX - from.x
            const dy = e.clientY - from.y
            if (Math.sign(dx) === sign && Math.abs(dx) >= SWIPE_DISTANCE && Math.abs(dx) > 1.5 * Math.abs(dy)) {
                onSwipeBack()
            } else if (Math.abs(dx) < TAP_SLOP && Math.abs(dy) < TAP_SLOP
                && !(e.target as HTMLElement).closest(INTERACTIVE)) {
                onTap()
            }
        },
        onPointerCancel: () => {
            start.current = null
        }
    }
}
