import {useEffect, useRef, useState} from "react";

// Counts from the number last shown (first `start`) to `target`. With reduced motion it jumps.
export const useCountUp = (target: number, reduceMotion: boolean, start = 0, delay = 350) => {
    const [shown, setShown] = useState(reduceMotion ? target : start)
    const from = useRef(shown)
    useEffect(() => {
        if (reduceMotion) {
            from.current = target
            setShown(target)
            return
        }
        const origin = from.current
        const t0 = performance.now()
        let frame = 0
        const tick = (t: number) => {
            const k = Math.max(0, Math.min(1, (t - t0 - delay) / 700))
            const value = Math.round(origin + (target - origin) * k * (2 - k))
            from.current = value
            setShown(value)
            if (k < 1) frame = requestAnimationFrame(tick)
        }
        frame = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(frame)
    }, [target, reduceMotion, delay])
    return shown
}
