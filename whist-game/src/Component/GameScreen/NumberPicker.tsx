import {useEffect, useLayoutEffect, useRef, useState} from "react";
import {useT} from "../../i18n";
import {Kind, pickerNumbers, pickerReason, SheetRound} from "./gameSheet";

interface NumberPickerProps {
    round: SheetRound
    player: number
    playerName: string
    avatarColor: string
    // the cell the picker sits beside, and the screen it must stay inside
    anchor: HTMLElement | null
    container: HTMLElement | null
    // the server takes a round's tricks only once the round before it has some: until then there is no Won row
    wonAllowed: boolean
    onPick: (kind: Kind, value: number) => void
    onClose: () => void
}

// The two-tap entry: tap a cell, a picker opens beside it, tap a number. A cell with no call shows the Call row;
// a cell with a call shows Call and Won, the one that is not expected dimmed. Purple is Call, teal is Won.
export const NumberPicker = (props: NumberPickerProps) => {
    const {t} = useT()
    const rowLabel: Record<Kind, string> = {call: t('picker.call'), won: t('picker.won')}
    const {round, player, anchor, container, onPick, onClose} = props
    const cell = round.cells[player]
    const kinds: Kind[] = cell.call === null || !props.wonAllowed ? ['call'] : ['call', 'won']
    const expected: Kind | null = cell.call === null ? 'call' : cell.won === null && props.wonAllowed ? 'won' : null
    const popRef = useRef<HTMLDivElement>(null)
    const [top, setTop] = useState(6)

    // below the cell when it fits, otherwise above it; it scrolls inside itself when taller than the screen
    useLayoutEffect(() => {
        const pop = popRef.current
        if (!pop || !anchor || !container) return
        const a = anchor.getBoundingClientRect(), b = container.getBoundingClientRect()
        const below = a.bottom - b.top + 6
        const fits = below + pop.offsetHeight < b.height - 6
        setTop(Math.max(6, fits ? below : a.top - b.top - pop.offsetHeight - 6))
    })

    // keyboard and screen reader users: focus moves into the picker (the first number that can be tapped in the
    // row being filled) and goes back to the cell when it closes
    useEffect(() => {
        const cellBefore = document.activeElement as HTMLElement | null
        const pop = popRef.current
        const row = pop?.querySelector(`.gsPopRow.${expected ?? 'call'}`)
        ;(row?.querySelector('.gsNum:not(:disabled)') as HTMLElement | null ?? pop)?.focus({preventScroll: true})
        return () => {
            if (cellBefore?.isConnected && (!document.activeElement || document.activeElement === document.body || pop?.contains(document.activeElement))) {
                cellBefore.focus({preventScroll: true})
            }
        }
        // only when the picker opens or moves to another cell
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [round.roundNo, player])

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
        const onDown = (e: PointerEvent) => {
            const target = e.target as Element | null
            // a tap on another cell is handled by that cell, which moves the picker there
            if (target && !popRef.current?.contains(target) && !target.closest('[data-cell]')) onClose()
        }
        document.addEventListener('keydown', onKey)
        document.addEventListener('pointerdown', onDown)
        return () => {
            document.removeEventListener('keydown', onKey)
            document.removeEventListener('pointerdown', onDown)
        }
    }, [onClose])

    const rows = kinds.map((kind) => ({kind, numbers: pickerNumbers(round, player, kind)}))
    // the row that is being filled first; a corrected cell may have greyed numbers in either row
    const reason = [...rows].sort((a, b) => Number(b.kind === expected) - Number(a.kind === expected))
        .map((r) => pickerReason(round, player, r.kind, r.numbers)).find(Boolean) ?? null

    return (
        <div ref={popRef} className='gsPop' style={{top}} role='dialog' tabIndex={-1}
             aria-label={t('picker.aria', {name: props.playerName, round: round.roundNo})}>
            <div className='gsPopHead'>
                <span className='gsAv' style={{background: props.avatarColor, width: 24, height: 24, fontSize: 11}}>
                    {props.playerName.charAt(0).toUpperCase()}
                </span>
                <b>{props.playerName}</b>
                <span>{t('game.roundTitle', {round: round.roundNo, cards: t('unit.cards', {count: round.cards})})}</span>
                <button className='gsPopClose' aria-label={t('picker.close')} onClick={onClose}>×</button>
            </div>
            {rows.map(({kind, numbers}) => (
                <div key={kind} className={`gsPopRow ${kind} ${expected && expected !== kind ? 'quiet' : ''}`}>
                    <i>{rowLabel[kind]}</i>
                    <div className='gsNums'>
                        {numbers.map(({value, allowed}) => (
                            <button key={value} className={`gsNum ${cell[kind] === value ? 'on' : ''}`} disabled={!allowed}
                                    aria-label={t('picker.number', {kind: rowLabel[kind], value})} aria-pressed={cell[kind] === value}
                                    onClick={() => onPick(kind, value)}>{value}</button>
                        ))}
                    </div>
                </div>
            ))}
            {reason && <div className='gsWhy'>{reason}</div>}
        </div>
    )
}
