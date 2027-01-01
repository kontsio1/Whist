import React, {useEffect, useRef, useState} from "react";
import {useT} from "../../i18n";
import {MedalEvent} from "../../Utils/achievements";
import {MedalId} from "../../Utils/medals";
import {useReducedMotion} from "../Autoplay/useReducedMotion";
import "./Achievements.css";

export const SHOW_MS = 4000 // the card stays this long (flight and flip included), then leaves
export const LEAVE_MS = 380

const ICON: Record<MedalId, string> = {
    champion: '\u{1F3C6}', sharpshooter: '\u{1F3AF}', lionheart: '\u{1F981}', zen: '\u{1F9D8}', comeback: '\u{1F680}',
    highRoller: '\u{1F4B0}', soClose: '\u{1F62C}', woodenSpoon: '\u{1F944}', regular: '\u{1F4C5}',
}
const SEAT_COLOURS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)']
const BITS = Array.from({length: 24}, (_, i) => {
    const angle = i / 24 * 2 * Math.PI, radius = 170 * (.5 + (i * 37 % 10) / 14)
    return {x: Math.round(Math.cos(angle) * radius), y: Math.round(Math.sin(angle) * radius + 90), r: i * 97, c: i % 4 + 1}
})

interface Props {
    /** Every medal earned so far that is still earned. A new one joins the queue, one that is no longer in the list leaves it. */
    events: MedalEvent[]
    /** True while the number picker is open: the card waits and is not drawn. */
    paused?: boolean
    /** Called when a card starts to show (once per start). */
    onShown?: (event: MedalEvent) => void
}

// The card reveal: a card flies in face down, turns over to the medal, the player and the rule, confetti falls, and
// it leaves after about four seconds. Only one card at a time. It takes no taps and no focus, so the table underneath
// stays usable; with reduced motion the card is just there, still, for the same time.
export const AchievementLayer = ({events, paused = false, onShown}: Props) => {
    const {t} = useT()
    const reduce = useReducedMotion()
    const [queue, setQueue] = useState<MedalEvent[]>([])
    const [leaving, setLeaving] = useState(false)
    const [said, setSaid] = useState('')
    const taken = useRef(new Set<string>()) // the keys already queued; a key that is gone may come back and is then new
    const head = queue[0]

    useEffect(() => {
        const keys = new Set(events.map((e) => e.key))
        taken.current.forEach((k) => { if (!keys.has(k)) taken.current.delete(k) })
        const fresh = events.filter((e) => !taken.current.has(e.key))
        fresh.forEach((e) => taken.current.add(e.key))
        setQueue((q) => {
            const kept = q.filter((e) => keys.has(e.key))
            return kept.length === q.length && fresh.length === 0 ? q : [...kept, ...fresh]
        })
    }, [events])

    useEffect(() => {
        setLeaving(false)
        if (!head || paused) return
        let gone: ReturnType<typeof setTimeout> | undefined
        const out = setTimeout(() => {
            if (reduce) return setQueue((q) => q.slice(1))
            setLeaving(true)
            gone = setTimeout(() => setQueue((q) => q.slice(1)), LEAVE_MS)
        }, SHOW_MS)
        return () => { clearTimeout(out); clearTimeout(gone) }
    }, [head?.key, paused, reduce]) // eslint-disable-line react-hooks/exhaustive-deps

    const line = (e: MedalEvent) => t('ach.announce', {name: e.name, medal: t(`ach.medal.${e.medal}`), tier: t(`ach.tier.${e.tier}`), rule: t(`ach.rule.${e.medal}`, {count: e.threshold})})
    // said once per card: a pause (the picker) neither clears it nor repeats it
    const spoken = useRef<string | null>(null)
    useEffect(() => {
        if (!head) { spoken.current = null; setSaid(''); return }
        if (paused || spoken.current === head.key) return
        spoken.current = head.key
        setSaid(line(head))
    }, [head?.key, paused]) // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { if (head && !paused) onShown?.(head) }, [head?.key, paused]) // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <>
            <div className='achSr' role='status' aria-live='polite'>{said}</div>
            {head && !paused && (
                <div className={`achLayer${reduce ? ' still' : ''}${leaving ? ' out' : ''}`} data-testid='achievement' aria-hidden='true' key={head.key}>
                    <div className='achVeil'/>
                    <div className='achCard'>
                        <div className='achFlip'>
                            <div className='achFace'>
                                <span className={`achMedal t${head.tier}`}>{ICON[head.medal]}</span>
                                <b className='achName'>{t(`ach.medal.${head.medal}`)}</b>
                                <span className='achWho'>
                                    <span className='achAv' style={{background: SEAT_COLOURS[head.seat % 6]}}>{Array.from(head.name)[0]?.toUpperCase() ?? '?'}</span>
                                    <b>{head.name}</b>
                                </span>
                                <span className='achRule'>{t(`ach.tier.${head.tier}`)} · {t(`ach.rule.${head.medal}`, {count: head.threshold})}</span>
                            </div>
                            <div className='achBack'/>
                        </div>
                    </div>
                    {!reduce && BITS.map((b, i) => (
                        <i key={i} className={`achBit c${b.c}`} data-testid='confetti' style={{'--x': `${b.x}px`, '--y': `${b.y}px`, '--r': `${b.r}deg`} as React.CSSProperties}/>
                    ))}
                </div>
            )}
        </>
    )
}
