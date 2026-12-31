import React, {useEffect, useRef, useState} from "react";
import {useLocation, useNavigate} from "react-router-dom";
import {
    addPlayer, canStart, clipName, dropSeat, MAX_NAME, MAX_PLAYERS, movePlayer, nameProblem, removePlayer, Seating,
    setDealer, startLabel
} from "../Utils/seating";
import {getRecentPlayers, rememberPlayers} from "../Utils/recentPlayers";
import {loadSavedGame, SavedGame} from "../Utils/savedGame";
import {DEALER_NOT_SET, startGame} from "../Utils/startGame";
import {ReplaceGameSheet} from "./ReplaceGameSheet";
import {SeatAvatar} from "./screenParts";
import "./screens.css";

/** Router state Home sets when the player has already said "Erase it and start new", so setup does not ask again. */
export const REPLACE_CONFIRMED = {replaceConfirmed: true}

const START_FAILED = "Could not start the game. Check the connection and try again."
const DEALER_FAILED = "The players were saved, but the first dealer could not be set. Tap Start to try again."
const ROW_GAP = 6 // the space between two seat rows (matches the stylesheet)

export const GameSetup = () => {
    const navigate = useNavigate()
    const location = useLocation()
    // Home's "Erase it and start new" arrives as router state. It is read once and then removed from this history
    // entry, so Back or a reload to this page asks again instead of erasing a game that was started in between.
    const confirmed = useRef((location.state as typeof REPLACE_CONFIRMED | null)?.replaceConfirmed === true).current
    useEffect(() => {
        if (location.state !== null) navigate(location.pathname, {replace: true, state: null})
    }, [location.state, location.pathname, navigate])
    const [seating, setSeating] = useState<Seating>({names: [], dealer: 0})
    const [text, setText] = useState('')
    const [message, setMessage] = useState('')
    const [recent, setRecent] = useState<string[]>([])
    const [starting, setStarting] = useState(false)
    const [failed, setFailed] = useState('')
    const [toReplace, setToReplace] = useState<SavedGame | null>(null)
    const [drag, setDrag] = useState<{ index: number, offset: number } | null>(null)
    const inputRef = useRef<HTMLInputElement>(null)
    const {names, dealer} = seating
    const full = names.length >= MAX_PLAYERS

    useEffect(() => {
        let alive = true
        getRecentPlayers().then(list => alive && setRecent(list))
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
        setMessage(cut ? `Names can be up to ${MAX_NAME} characters.` : '')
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

    const ownGame = useRef(false) // set when only the dealer failed: the saved game is the one this screen just made
    const begin = async () => {
        setStarting(true)
        setFailed('')
        try {
            await startGame(names, dealer)
            await rememberPlayers(names)
            navigate('/game')
        } catch (e) {
            console.error(e)
            const dealerOnly = (e as { stage?: string })?.stage === DEALER_NOT_SET
            ownGame.current = dealerOnly
            setFailed(dealerOnly ? DEALER_FAILED : START_FAILED)
            setStarting(false)
        }
    }
    const onStart = async () => {
        if (!canStart(seating) || starting) return
        if (!confirmed && !ownGame.current) { // opened by a link, not from Home: look whether a game would be lost
            setStarting(true)
            setFailed('')
            let saved: SavedGame | null
            try {
                saved = await loadSavedGame()
            } catch (e) { // cannot tell whether a game would be lost, so do not start (a 404 or 500 on /users still reads
                // as "no game", right for a database that never held one, so only a network error or timeout stops here)
                console.error(e)
                setFailed(START_FAILED)
                setStarting(false)
                return
            }
            setStarting(false)
            if (saved) return setToReplace(saved)
        }
        begin()
    }

    return (
        <main className={'scr'}>
            <div className={'head'}>
                <h2>New game</h2>
                <p className={'sub'}>{names.length} of {MAX_PLAYERS} · seating order, clockwise</p>
                <form className={'addrow'} onSubmit={onSubmit}>
                    <input ref={inputRef} placeholder={'Player name'} aria-label={'player name'} value={text} autoComplete={'off'}
                           enterKeyHint={'done'} disabled={full} onChange={e => onType(e.target.value)}/>
                    <button className={'btn pri'} type={'submit'} disabled={full}>Add</button>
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
                        <button className={`dl${i === dealer ? ' on' : ''}`} aria-label={`${name} deals first`} aria-pressed={i === dealer}
                                onClick={() => setSeating(setDealer(seating, i))}>D</button>
                        <button className={'mv'} aria-label={`move ${name} up`} disabled={i === 0}
                                onClick={() => setSeating(movePlayer(seating, i, i - 1))}>&#9650;</button>
                        <button className={'mv'} aria-label={`move ${name} down`} disabled={i === names.length - 1}
                                onClick={() => setSeating(movePlayer(seating, i, i + 1))}>&#9660;</button>
                        <button className={'rm'} aria-label={`remove ${name}`}
                                onClick={() => { setSeating(removePlayer(seating, i)); setMessage('') }}>&times;</button>
                    </div>
                ))}
                {!full && recent.some(n => !names.some(x => x.toLowerCase() === n.toLowerCase())) && (
                    <>
                        <div className={'lbl'}>Recent</div>
                        <div className={'chips'}>
                            {recent.filter(n => !names.some(x => x.toLowerCase() === n.toLowerCase())).map(n => (
                                <button key={n} className={'chip'} onClick={() => add(n)}>+ {n}</button>
                            ))}
                        </div>
                    </>
                )}
            </div>
            <div className={'foot'}>
                {failed && <div className={'err'} role={'alert'} style={{textAlign: 'center'}}>{failed}</div>}
                <button className={'btn pri'} disabled={!canStart(seating) || starting} onClick={onStart}>
                    {starting || !canStart(seating)
                        ? <span>{starting ? 'Starting…' : startLabel(seating)}</span>
                        : <span className={'dealsFirst'}>Start · <span className={'dn'}>{names[dealer]}</span>&nbsp;deals first</span>}
                </button>
            </div>
            <ReplaceGameSheet game={toReplace} onKeep={() => setToReplace(null)}
                              onErase={() => { setToReplace(null); begin() }}/>
        </main>
    )
}
