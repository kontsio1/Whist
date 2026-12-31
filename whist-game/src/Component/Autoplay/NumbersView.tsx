import {useEffect, useRef, useState} from "react";
import {checkEntry, EntryState, GameData, pointsFor, Position} from "./autoplayFlow";
import {t, useT} from "../../i18n";
import {Avatar, Icon} from "./parts";

interface NumbersViewProps {
    data: GameData
    pos: Position
    entry: EntryState
    // the number shown as chosen, which can be ahead of what the server has confirmed
    shown?: number
    onPick: (value: number) => void
    // a pick is being saved: more taps wait
    busy?: boolean
}

const Segments = ({total, filled, pending}: {total: number, filled: number, pending: number}) => (
    <div className="apSegs" aria-hidden="true">
        {Array.from({length: total}, (_, k) => <i key={k} className={k < filled ? 'on' : k < filled + pending ? 'pend' : ''}/>)}
    </div>
)

interface Message {
    tone: '' | 'warn' | 'bad'
    icon: 'lock' | 'info' | 'stop'
    title: string
    text: string
    segments?: {filled: number, pending: number}
}

// What the rule chip says: neutral (the running total), amber (a rule applies to this player),
// red (a number that is not allowed was just tried).
const chipFor = (entry: EntryState, name: string, shown: number | undefined, turn: number): Message => {
    const {cards, taken, forbidden, required} = entry
    const left = cards - taken
    if (entry.kind === 'call') {
        if (forbidden !== null) {
            return {tone: 'warn', icon: 'lock', title: t('ap.chipDealerTitle', {value: forbidden}),
                text: t('ap.chipDealerText', {taken, cards, value: forbidden}),
                segments: {filled: Math.min(taken, cards), pending: 0}}
        }
        return {tone: '', icon: 'info', title: t('ap.chipCallsTitle', {taken, cards}),
            text: turn === 0 ? t('ap.first') : taken > cards ? t('ap.overBy', {n: taken - cards}) : t('ap.leftBefore', {n: left}),
            segments: {filled: Math.min(taken, cards), pending: shown ? Math.min(shown, Math.max(0, left)) : 0}}
    }
    if (required !== null) {
        return required < 0
            ? {tone: 'bad', icon: 'stop', title: t('ap.tooMany'), text: t('ap.tooManyText', {taken, cards})}
            : {tone: 'warn', icon: 'lock', title: t('ap.mustTitle', {n: required}),
                text: t('ap.mustText', {taken, cards, name, required}),
                segments: {filled: Math.min(taken, cards), pending: required}}
    }
    return {tone: '', icon: 'info', title: t('ap.handedTitle', {taken, cards}),
        text: t('ap.stillToGive', {count: Math.max(left, 0)}),
        segments: {filled: Math.min(taken, cards), pending: Math.min(shown ?? 0, Math.max(left, 0))}}
}

// One call or trick: big number buttons, the rule chip, and (for tricks) the points it earns.
export const NumbersView = ({data, pos, entry, shown, onPick, busy}: NumbersViewProps) => {
    useT()
    const [refusal, setRefusal] = useState<Message>()
    const [refusals, setRefusals] = useState(0)
    const [shaking, setShaking] = useState<number>()
    const grid = useRef<HTMLDivElement>(null)
    const name = data.playerNames[entry.player]
    // on a small screen with many cards, bring the number that matters (the locked or the only valid one) into view
    useEffect(() => {
        // only the step itself scrolls (scrollIntoView would also move the clipped parents sideways during the slide-in)
        const target = grid.current?.querySelector<HTMLElement>('.lock, .must')
        const view = grid.current?.closest<HTMLElement>('.apView')
        if (target && view) view.scrollTop = target.offsetTop - view.clientHeight / 2 + target.offsetHeight / 2
    }, [])
    const {cards, kind} = entry
    const isCall = kind === 'call'
    const columns = Math.min(cards + 1, cards + 1 <= 6 ? 3 : 4)

    const refuse = (n: number, why?: string) => {
        const left = cards - entry.taken
        setRefusal(isCall
            ? {tone: 'bad', icon: 'stop', title: t('ap.notAllowed', {n}), text: why ?? t('ap.pickAnother')}
            : {tone: 'bad', icon: 'stop',
                title: entry.required !== null ? t('ap.mustTitle', {n: entry.required}) : t('ap.onlyLeft', {count: Math.max(left, 0)}),
                text: why ?? t('ap.addUp', {cards})})
        setShaking(n)
        setRefusals((count) => count + 1)
    }
    const pick = (n: number) => {
        const verdict = checkEntry(entry, n)
        if (!verdict.ok) return refuse(n, verdict.message)
        if (busy) return
        setRefusal(undefined)
        onPick(n)
    }

    const message = refusal ?? chipFor(entry, name, shown, pos.player)
    const hit = entry.called === shown
    return (
        <>
            <div className="apWho">
                <Avatar name={name} player={entry.player}/>
                <h2 title={name}>{name}</h2>
                <p>{isCall ? t('ap.qCall') : t('ap.qTricks')}</p>
                {!isCall ? <span className="apTag">{t('ap.calledTag', {n: entry.called ?? '-'})}</span>
                    : entry.isLast ? <span className="apTag">{t('ap.dealerLast')}</span> : null}
            </div>
            <div className="apGrid" ref={grid} data-no-advance role="group" aria-busy={busy || undefined} aria-label={t(isCall ? 'ap.groupCall' : 'ap.groupTricks', {name})}
                 style={{gridTemplateColumns: `repeat(${columns}, 1fr)`}}>
                {Array.from({length: cards + 1}, (_, n) => {
                    const locked = isCall && n === entry.forbidden
                    const blocked = !isCall && !checkEntry(entry, n).ok
                    const must = !isCall && entry.required === n && shown !== n
                    return (
                        <button key={n} data-n={n} type="button"
                                className={['apNum', shown === n && 'sel', locked && 'lock', blocked && 'off', must && 'must',
                                    shaking === n && 'shake'].filter(Boolean).join(' ')}
                                aria-pressed={shown === n}
                                aria-label={locked ? t('ap.notAllowedAria', {n}) : undefined}
                                aria-disabled={locked || blocked ? true : undefined}
                                onAnimationEnd={() => setShaking(undefined)}
                                onClick={() => pick(n)}>
                        {n}{locked && <Icon name="lock"/>}
                    </button>
                    )
                })}
            </div>
            <div data-no-advance role="status" className={`apChip ${message.tone}${refusal ? ' shake' : ''}`}
                 key={refusal ? `refused-${refusals}` : 'rule'}>
                <div className="ic"><Icon name={message.icon}/></div>
                <div style={{flex: 1}}>
                    <b>{message.title}</b>
                    <small>{message.text}</small>
                    {message.segments && <Segments total={cards} {...message.segments}/>}
                </div>
            </div>
            {!isCall && shown !== undefined && (
                <div className={`apPreview${hit ? ' hit' : ''}`}>
                    <span style={{color: hit ? 'var(--win)' : 'var(--muted)'}}><Icon name={hit ? 'check' : 'info'}/></span>
                    <div>
                        <b>{hit ? t('ap.exactCall') : t('ap.missedCall')}</b>
                        <small>{t('ap.previewLine', {call: entry.called ?? '-', won: shown})}{hit ? t('ap.bonus') : ''}</small>
                    </div>
                    <span className="pts">+{pointsFor(entry.called, shown)}</span>
                </div>
            )}
        </>
    )
}
