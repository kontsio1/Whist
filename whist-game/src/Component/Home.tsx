import React, {useEffect, useLayoutEffect, useRef, useState} from "react";
import {Link, useNavigate} from "react-router-dom";
import {useT} from "../i18n";
import {inProgress, startRematch, statusText} from "../Utils/menu";
import {leadText, SavedGame} from "../Utils/savedGame";
import {Loading, useMinLoop} from "./Loaders/Loading";
import {useSavedGame} from "../Utils/useSavedGame";
import {useReducedMotion} from "./Autoplay/useReducedMotion";
import {REPLACE_CONFIRMED} from "./GameSetup";
import {ReplaceGameSheet} from "./ReplaceGameSheet";
import {SettingsMenu} from "./SettingsMenu";
import "./screens.css";

/** How long the chosen card takes to grow into its screen (matches `pick` in screens.css). */
export const PICK_MS = 750

/** The home screen is laid out once on this canvas and scaled to fit the screen, so every card keeps its 5:7 shape. */
export const CANVAS_W = 320, CANVAS_H = 568
export const fitScale = (width: number, height: number) => Math.min(width / CANVAS_W, height / CANVAS_H)

/** The scale that fits the canvas into the element `ref` points at; it follows the element's size (a turned phone, a resized window).
 *  An element with no size (a test's fake DOM) leaves the scale at 1. */
const useFit = (ref: React.RefObject<HTMLElement>) => {
    const [scale, setScale] = useState(1)
    useLayoutEffect(() => {
        const el = ref.current
        if (!el) return
        const measure = () => { if (el.clientWidth && el.clientHeight) setScale(fitScale(el.clientWidth, el.clientHeight)) }
        measure()
        if (typeof ResizeObserver === 'undefined') { window.addEventListener('resize', measure); return () => window.removeEventListener('resize', measure) }
        const watch = new ResizeObserver(measure)
        watch.observe(el)
        return () => watch.disconnect()
    }, [ref])
    return scale
}

/** The four suits as vector paths around (0, 0), about 100 units across. */
const SUIT_PATH: Record<string, string> = {
    '♠': 'M0-50C14-28 46-12 46 12C46 38 14 40 5 22C6 36 10 44 18 50H-18C-10 44-6 36-5 22C-14 40-46 38-46 12C-46-12-14-28 0-50Z',
    '♥': 'M0 48C-18 30-48 10-48-16C-48-48-8-52 0-24C8-52 48-48 48-16C48 10 18 30 0 48Z',
    '♣': 'M0-48a22 22 0 0 1 15 38a22 22 0 1 1-10 30C6 34 10 44 18 50H-18C-10 44-6 34-5 20a22 22 0 1 1-10-30A22 22 0 0 1 0-48Z',
    '♦': 'M0-50L38 0L0 50L-38 0Z',
}

/** Breaks a text into lines of at most `max` characters, at spaces. */
export const wrapLines = (text: string, max: number): string[] => {
    const lines: string[] = []
    let line = ''
    text.split(/\s+/).filter(Boolean).forEach(word => {
        if (line && `${line} ${word}`.length > max) { lines.push(line); line = word }
        else line = line ? `${line} ${word}` : word
    })
    return line ? [...lines, line] : lines
}

/** One line of card text. A line the estimated width of which is over the card is squeezed to fit instead of running off it. */
const CardText = ({y, size, text, fill, mono}: { y: number, size: number, text: string, fill?: string, mono?: boolean }) => {
    const width = text.length * size * (mono ? .6 : .55)
    return <text x={50} y={y} textAnchor={'middle'} fontSize={size} fill={fill}
                 style={mono ? {fontFamily: 'var(--head)', fontWeight: 700} : undefined}
                 {...(width > 88 ? {textLength: 88, lengthAdjust: 'spacingAndGlyphs'} : {})}>{text}</text>
}

/** The lines under a card's name: the largest type (6.6 down to 5.4) that fits `room` lines; at the smallest, the last line that fits ends in an ellipsis. */
export const fitHint = (hint: string[], room: number): { size: number, lines: string[] } => {
    for (let size = 6.6; size >= 5.4; size -= .4) {
        const lines = hint.flatMap(h => wrapLines(h, Math.floor(88 / (size * .55))))
        if (lines.length <= room) return {size, lines}
    }
    const size = 5.4, lines = hint.flatMap(h => wrapLines(h, Math.floor(88 / (size * .55)))).slice(0, Math.max(room, 0))
    if (lines.length) lines[lines.length - 1] = `${lines[lines.length - 1].replace(/[\s…]+$/, '')}…`
    return {size, lines}
}

/** The bottom of the text on a card, in its 100 x 140 box. */
const TEXT_BOTTOM = 133

/** A card face drawn as vectors in a 100 x 140 box: it is redrawn sharp at any size, so the chosen card can grow without going blurry. */
const CardArt = ({rank, suit, label, hint = [], big}: { rank: string, suit: string, label: string, hint?: string[], big?: boolean }) => {
    const ink = suit === '♥' || suit === '♦' ? 'var(--card-red)' : 'var(--card-ink)'
    const size = big ? 10 : 11.5, head = wrapLines(label, Math.floor(88 / (size * .6)))
    const labelY = big ? 90 : 92
    const hintY = labelY + (head.length - 1) * (size + 2) + 12, STEP = 8
    const {size: hintSize, lines} = fitHint(hint, Math.floor((TEXT_BOTTOM - hintY) / STEP) + 1)
    return (
        <svg viewBox={'0 0 100 140'} aria-hidden focusable={false}>
            <rect width={100} height={140} rx={9} fill={'var(--card-face)'}/>
            <g fill={ink}>
                <text x={9} y={big ? 19 : 17} fontSize={big ? 13 : 12} fontWeight={700} style={{fontFamily: 'Georgia, serif'}}>{rank}</text>
                <path transform={`translate(14 ${big ? 30 : 28}) scale(.11)`} d={SUIT_PATH[suit]}/>
                <path transform={`translate(50 ${big ? 53 : 52}) scale(${big ? .42 : .3})`} d={SUIT_PATH[suit]}/>
            </g>
            {head.map((l, k) => <CardText key={k} y={labelY + k * (size + 2)} size={size} text={l} fill={'var(--card-ink)'} mono/>)}
            {lines.map((l, k) => <CardText key={k} y={hintY + k * STEP} size={hintSize} text={l} fill={'var(--card-ink)'}/>)}
        </svg>
    )
}

interface CardProps {
    rank: string
    suit: string
    label: string
    hint?: string[]             // lines under the name of the big card
    tilt?: number
    index?: number              // place among the small cards
    order: number               // the turn in which it is dealt (and flips face up)
    big?: boolean
    chosen?: boolean
    disabled?: boolean
    onPick: (el: HTMLButtonElement) => void
}

/** One playing card, in a slot that keeps its place in the layout when the card is taken out of it to grow. Its label (and hint) are its name
 *  for screen readers; the drawing is decoration. */
const Card = ({rank, suit, label, hint, tilt = 0, index = 0, order, big, chosen, disabled, onPick}: CardProps) => {
    const red = suit === '♥' || suit === '♦'
    const style = {'--r': `${tilt}deg`, '--i': index, '--k': order} as React.CSSProperties
    return (
        <div className={`slot ${big ? 'big' : 'small'}`}>
            <button type={'button'} className={`pc ${big ? 'big' : 'small'}${red ? ' red' : ''}${chosen ? ' chosen' : ''}`} style={style}
                    disabled={disabled} onClick={e => onPick(e.currentTarget)}>
                <span className={'in'}>
                    <span className={'face'}><CardArt rank={rank} suit={suit} label={label} hint={hint} big={big}/></span>
                    <span className={'back'} aria-hidden/>
                </span>
                <span className={'sr'}><b>{label}</b>{hint && hint.map((line, k) => <small key={k}>{line}</small>)}</span>
            </button>
        </div>
    )
}

/** The main menu, "Big ace": one large card for what you most likely want (Resume, or New game when nothing is in progress),
 *  three small ones (New game or Rematch, History, Statistics), what the game stands at, and Players and Rules.
 *  A game in progress is kept as abandoned when a new one is started, and it says so. Tapping a card plays it
 *  (the others fall, it grows into its screen) unless the player asked for reduced motion: then the screen opens at once. */
export const Home = () => {
    const navigate = useNavigate()
    const {t} = useT()
    const reduced = useReducedMotion()
    const {state, reload} = useSavedGame()
    const [asking, setAsking] = useState<SavedGame | null>(null)
    const [busy, setBusy] = useState(false)
    const [failed, setFailed] = useState(false)
    const [chosen, setChosen] = useState<string | null>(null)
    const stage = useRef<HTMLDivElement>(null)
    const screenRef = useRef<HTMLElement>(null)
    const scale = useFit(screenRef)
    const timer = useRef<number>()
    const game = state.status === 'ready' ? state.game : null
    const running = inProgress(game)
    const noGame = state.status === 'ready' && !game // nothing to show statistics of yet
    const loading = useMinLoop(state.status === 'loading')

    useEffect(() => () => window.clearTimeout(timer.current), [])

    /** Plays the chosen card, then runs its action (at once when `plain`: New game beside a game in progress only asks). The timer (not an animation event) ends it, so a tab that is in the
     *  background, or a second tap while it plays, can never leave the menu stuck. */
    const play = (key: string, el: HTMLButtonElement, action: () => void, plain = false) => {
        if (chosen) return
        if (reduced || plain) return action()
        // how far its centre goes, in canvas pixels (the screen is scaled), measured on its slot, which the hover and the tilt do not move
        const from = el.parentElement!.getBoundingClientRect(), to = stage.current?.getBoundingClientRect()
        if (to) {
            el.style.setProperty('--dx', `${(to.left + to.width / 2 - (from.left + from.width / 2)) / scale}px`)
            el.style.setProperty('--dy', `${(to.top + to.height / 2 - (from.top + from.height / 2)) / scale}px`)
        }
        setChosen(key)
        timer.current = window.setTimeout(action, PICK_MS)
    }
    const open = (to: string) => () => navigate(to)
    const onNew = () => {
        if (running) setAsking(game)
        else navigate('/setup')
    }
    const onRematch = async () => {
        if (!game || busy) return
        setBusy(true)
        setFailed(false)
        try {
            navigate(`/game/${await startRematch(game.id)}`)
        } catch (e) {
            console.error(e)
            setFailed(true)
            setBusy(false)
            setChosen(null)
        }
    }
    const big = running
        ? {key: 'resume', rank: 'A', suit: '♠', label: t('menu.resume'), hint: [t('menu.round', {round: game!.round, total: game!.totalRounds}), leadText(game!)].filter(Boolean), action: open(`/game/${game!.id}`)}
        : {key: 'new', rank: 'A', suit: '♠', label: t('home.newGame'), hint: [t('menu.newHint')], action: onNew}

    const card = (key: string, rank: string, suit: string, label: string, action: () => void, index: number, count: number, disabled = false) =>
        <Card key={key} rank={rank} suit={suit} label={label} tilt={(index - (count - 1) / 2) * 3} index={index} order={index + 1} chosen={chosen === key} disabled={disabled}
              onPick={el => play(key, el, action, running && key === 'new')}/>
    // the row: New game beside a game in progress, Rematch beside none (and none at all with no earlier game)
    const small = [
        ...(running ? [['new', 'K', '♥', t('home.newGame'), onNew, false]] : game ? [['rematch', 'K', '♥', t('menu.rematch'), onRematch, busy]] : []),
        ['history', 'Q', '♣', t('menu.history'), open('/history'), false],
        ['stats', 'J', '♦', t('nav.stats'), open('/statistics'), noGame],
    ] as [string, string, string, string, () => void, boolean][]

    return (
        <main ref={screenRef} className={`scr menuScr${chosen ? ' leaving' : ''}${reduced ? ' still' : ''}`}>
            <SettingsMenu className={'smCorner'}/>
            <div className={'canvas'} style={{transform: `translate(-50%, -50%) scale(${scale})`}}>
                <div className={'brand'}>
                    <h2>♠ WHIST</h2>
                    <p className={'sub'}>{t('menu.tagline')}</p>
                </div>
                {/* while it loads the deck waits where the big card will be, then deals the cards into their places */}
                <div className={'stage'} ref={stage}>
                    {loading && <div className={'slot big'}><Loading/></div>}
                    {!loading && <>
                        <Card big rank={big.rank} suit={big.suit} label={big.label} hint={big.hint} order={0} chosen={chosen === big.key}
                              onPick={el => play(big.key, el, big.action)}/>
                        <div className={'row'} style={{'--n': small.length} as React.CSSProperties}>
                            {small.map(([key, rank, suit, label, action, disabled], i) => card(key, rank, suit, label, action, i, small.length, disabled))}
                        </div>
                    </>}
                </div>
                <div className={'notes'}>
                    {!loading && state.status === 'error' && (
                        <p className={'status'} role={'alert'}>{t('home.noServer')} <button className={'again'} onClick={reload}>{t('common.tryAgain')}</button></p>
                    )}
                    {!loading && state.status === 'ready' && <p className={'status'} role={'status'}>{statusText(game)}</p>}
                    {failed && <p className={'status'} role={'alert'}>{t('menu.rematchFailed')}</p>}
                </div>
                <div className={'foot menuFoot'}>
                    <Link className={'btn small'} to={'/players'}>{t('nav.players')}</Link>
                    <Link className={'btn small'} to={'/rules'}>{t('nav.rules')}</Link>
                </div>
            </div>
            <ReplaceGameSheet game={asking} onBack={() => setAsking(null)}
                              onStart={() => { setAsking(null); navigate('/setup', {state: REPLACE_CONFIRMED}) }}/>
        </main>
    )
}
