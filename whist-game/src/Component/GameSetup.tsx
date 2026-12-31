import React, {useEffect, useRef, useState} from "react";
import {useLocation, useNavigate} from "react-router-dom";
import {useT} from "../i18n";
import {
    addPlayer, canStart, clipName, dropSeat, MAX_NAME, MAX_PLAYERS, movePlayer, nameProblem, playersFor, removePlayer,
    Seating, setDealer, startLabel
} from "../Utils/seating";
import {getKnownPlayers, KEEP} from "../Utils/recentPlayers";
import {createGame, Player} from "../Utils/gamesApi";
import {refusalText} from "../Utils/serverErrors";
import {loadSavedGame, SavedGame} from "../Utils/savedGame";
import {inProgress} from "../Utils/menu";
import {ReplaceGameSheet} from "./ReplaceGameSheet";
import {SeatAvatar} from "./screenParts";
import "./screens.css";
import {SettingsMenu} from "./SettingsMenu";

/** Router state Home sets when the player has already said "Start a new game", so setup does not ask again. */
export const REPLACE_CONFIRMED = {replaceConfirmed: true}

const ROW_GAP = 6 // the space between two seat rows (matches the stylesheet)

export const GameSetup = () => {
    const navigate = useNavigate()
    const {t} = useT()
    const location = useLocation()
    // Home's "Start a new game" arrives as router state. It is read once and then removed from this history
    // entry, so Back or a reload to this page asks again instead of abandoning a game that was started in between.
    const confirmed = useRef((location.state as typeof REPLACE_CONFIRMED | null)?.replaceConfirmed === true).current
    useEffect(() => {
        if (location.state !== null) navigate(location.pathname, {replace: true, state: null})
    }, [location.state, location.pathname, navigate])
    const [seating, setSeating] = useState<Seating>({names: [], dealer: 0})
    const [text, setText] = useState('')
    const [message, setMessage] = useState('')
    const [known, setKnown] = useState<Player[]>([]) // the people the server already has, most-played first
    const [starting, setStarting] = useState(false)
    const [failed, setFailed] = useState('')
    const [toReplace, setToReplace] = useState<SavedGame | null>(null)
    const [drag, setDrag] = useState<{ index: number, offset: number } | null>(null)
    const inputRef = useRef<HTMLInputElement>(null)
    const {names, dealer} = seating
    const full = names.length >= MAX_PLAYERS
    const chips = known.filter(p => !names.some(x => x.toLowerCase() === p.name.toLowerCase())).slice(0, KEEP)

    useEffect(() => {
        let alive = true
        getKnownPlayers().then(list => alive && setKnown(list)).catch(e => console.error('Could not load the players', e))
        return () => { alive = false }
    }, [])

    const add = (name: string): boolean => {
        const problem = nameProblem(name, names)
        setMessage(problem)
        if (problem) return false
        setSeating(addPlayer(seating, name))
        return true
    }
    const onType = (value: string) => {
        const {text: clipped, cut} = clipName(value)
        setText(clipped)
        setMessage(cut ? t('setup.nameLong', {max: MAX_NAME}) : '')
    }
    const onSubmit = (e: React.FormEvent) => {
        e.preventDefault()
        if (add(text)) {
            setText('')
            inputRef.current?.focus({preventScroll: true})
        }
    }

    // dragging by the handle: the row follows the finger, and is dropped in the seat it was pulled to
    const startDrag = (e: React.PointerEvent<HTMLElement>, index: number) => {
        const row = e.currentTarget.parentElement as HTMLElement
        const startY = e.clientY
        const rowHeight = row.offsetHeight + ROW_GAP
        const handle = e.currentTarget
        handle.setPointerCapture?.(e.pointerId) // not in every test DOM
        setDrag({index, offset: 0})
        const onMove = (m: PointerEvent) => setDrag({index, offset: m.clientY - startY})
        const stop = () => {
            handle.removeEventListener('pointermove', onMove)
            handle.removeEventListener('pointerup', onUp)
            handle.removeEventListener('pointercancel', onCancel)
        }
        const onUp = (u: PointerEvent) => {
            stop()
            setSeating(s => movePlayer(s, index, dropSeat(index, u.clientY - startY, rowHeight, s.names.length)))
            setDrag(null)
        }
        const onCancel = () => { stop(); setDrag(null) }
        handle.addEventListener('pointermove', onMove)
        handle.addEventListener('pointerup', onUp)
        handle.addEventListener('pointercancel', onCancel)
    }

    const begin = async () => {
        setStarting(true)
        setFailed('')
        try {
            const game = await createGame(playersFor(names, known), dealer + 1)
            navigate(`/game/${game.id}`)
        } catch (e) {
            console.error(e)
            // a refusal from the server (for example a name used twice) says why; anything else is the connection
            setFailed(refusalText(e, t('setup.startFailed')))
            setStarting(false)
        }
    }
    const onStart = async () => {
        if (!canStart(seating) || starting) return
        if (!confirmed) { // opened by a link, not from Home: look whether a game would be lost
            setStarting(true)
            setFailed('')
            let saved: SavedGame | null
            try {
                saved = await loadSavedGame()
            } catch (e) { // cannot tell whether a game would be lost, so do not start
                console.error(e)
                setFailed(t('setup.startFailed'))
                setStarting(false)
                return
            }
            setStarting(false)
            if (inProgress(saved)) return setToReplace(saved) // a finished or abandoned game loses nothing
        }
        begin()
    }

    return (
        <main className={'scr'}>
            <SettingsMenu className={'smCorner'}/>
            <div className={'head'}>
                <h2>{t('setup.title')}</h2>
                <p className={'sub'}>{t('setup.count', {count: names.length, max: MAX_PLAYERS})}</p>
                <form className={'addrow'} onSubmit={onSubmit}>
                    <input ref={inputRef} placeholder={t('setup.placeholder')} aria-label={t('setup.nameLabel')} value={text} autoComplete={'off'}
                           enterKeyHint={'done'} disabled={full} onChange={e => onType(e.target.value)}/>
                    <button className={'btn pri'} type={'submit'} disabled={full}>{t('setup.add')}</button>
                </form>
                <div className={'err'} role={'alert'}>{message}</div>
            </div>
            <div className={'scroll'} style={{paddingTop: 6}}>
                {names.map((name, i) => (
                    <div key={`${name}`} className={`seat${drag?.index === i ? ' drag' : ''}`}
                         style={drag?.index === i ? {transform: `translateY(${drag.offset}px)`} : undefined}>
                        <span className={'grip'} aria-hidden onPointerDown={e => startDrag(e, i)}>&#8942;&#8942;</span>
                        <SeatAvatar name={name} seat={i}/>
                        <span className={'nm'}>{name}</span>
                        <button className={`dl${i === dealer ? ' on' : ''}`} aria-label={t('setup.dealsFirstAria', {name})} aria-pressed={i === dealer}
                                onClick={() => setSeating(setDealer(seating, i))}>{t('setup.dealerLetter')}</button>
                        <button className={'mv'} aria-label={t('setup.moveUp', {name})} disabled={i === 0}
                                onClick={() => setSeating(movePlayer(seating, i, i - 1))}>&#9650;</button>
                        <button className={'mv'} aria-label={t('setup.moveDown', {name})} disabled={i === names.length - 1}
                                onClick={() => setSeating(movePlayer(seating, i, i + 1))}>&#9660;</button>
                        <button className={'rm'} aria-label={t('setup.remove', {name})}
                                onClick={() => { setSeating(removePlayer(seating, i)); setMessage('') }}>&times;</button>
                    </div>
                ))}
                {!full && chips.length > 0 && (
                    <>
                        <div className={'lbl'}>{t('setup.recent')}</div>
                        <div className={'chips'}>
                            {chips.map(p => (
                                <button key={p.id} className={'chip'} onClick={() => add(p.name)}>+ {p.name}</button>
                            ))}
                        </div>
                    </>
                )}
            </div>
            <div className={'foot'}>
                {failed && <div className={'err'} role={'alert'} style={{textAlign: 'center'}}>{failed}</div>}
                <button className={'btn pri'} disabled={!canStart(seating) || starting} onClick={onStart}>
                    {starting || !canStart(seating)
                        ? <span>{starting ? t('setup.starting') : startLabel(seating)}</span>
                        : <span className={'dealsFirst'}>{t('setup.startPre')} <span className={'dn'}>{names[dealer]}</span>&nbsp;{t('setup.startPost')}</span>}
                </button>
            </div>
            <ReplaceGameSheet game={toReplace} onBack={() => setToReplace(null)}
                              onStart={() => { setToReplace(null); begin() }}/>
        </main>
    )
}
