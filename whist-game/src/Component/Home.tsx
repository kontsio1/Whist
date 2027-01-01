import React, {useEffect, useRef, useState} from "react";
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

interface CardProps {
    rank: string
    suit: string
    label: string
    hint?: string[]             // lines under the name of the big card
    tilt?: number
    index?: number              // place among the small cards: the order they flip face up
    big?: boolean
    chosen?: boolean
    disabled?: boolean
    onPick: (el: HTMLButtonElement) => void
}

/** One playing card. Its corner and suit are decoration: the label (and the hint) are its name. */
const Card = ({rank, suit, label, hint, tilt = 0, index = 0, big, chosen, disabled, onPick}: CardProps) => {
    const red = suit === '♥' || suit === '♦'
    const style = {'--r': `${tilt}deg`, '--i': index} as React.CSSProperties
    return (
        <button type={'button'} className={`pc ${big ? 'big' : 'small'}${red ? ' red' : ''}${chosen ? ' chosen' : ''}`} style={style}
                disabled={disabled} onClick={e => onPick(e.currentTarget)}>
            <span className={'in'}>
                <span className={'face'}>
                    <em aria-hidden>{rank}<br/>{suit}</em>
                    <i aria-hidden>{suit}</i>
                    <b>{label}</b>
                    {hint && hint.map((line, k) => <small key={k}>{line}</small>)}
                </span>
                <span className={'back'} aria-hidden/>
            </span>
        </button>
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
        const from = el.getBoundingClientRect(), to = stage.current?.getBoundingClientRect()
        if (to) {
            el.style.setProperty('--dx', `${to.left + to.width / 2 - (from.left + from.width / 2)}px`)
            el.style.setProperty('--dy', `${to.top + to.height / 2 - (from.top + from.height / 2)}px`)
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
        <Card key={key} rank={rank} suit={suit} label={label} tilt={(index - (count - 1) / 2) * 3} index={index} chosen={chosen === key} disabled={disabled}
              onPick={el => play(key, el, action, running && key === 'new')}/>
    // the row: New game beside a game in progress, Rematch beside none (and none at all with no earlier game)
    const small = [
        ...(running ? [['new', 'K', '♥', t('home.newGame'), onNew, false]] : game ? [['rematch', 'K', '♥', t('menu.rematch'), onRematch, busy]] : []),
        ['history', 'Q', '♣', t('menu.history'), open('/history'), false],
        ['stats', 'J', '♦', t('nav.stats'), open('/statistics'), noGame],
    ] as [string, string, string, string, () => void, boolean][]

    return (
        <main className={`scr menuScr${chosen ? ' leaving' : ''}`}>
            <SettingsMenu className={'smCorner'}/>
            <div className={'brand'}>
                <h2>♠ WHIST</h2>
                <p className={'sub'}>{t('menu.tagline')}</p>
            </div>
            <div className={'scroll'}>
                {loading && <Loading/>}
                {!loading && <div className={'stage'} ref={stage}>
                    <Card big rank={big.rank} suit={big.suit} label={big.label} hint={big.hint} chosen={chosen === big.key}
                          onPick={el => play(big.key, el, big.action)}/>
                    <div className={'row'}>
                        {small.map(([key, rank, suit, label, action, disabled], i) => card(key, rank, suit, label, action, i, small.length, disabled))}
                    </div>
                </div>}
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
            <ReplaceGameSheet game={asking} onBack={() => setAsking(null)}
                              onStart={() => { setAsking(null); navigate('/setup', {state: REPLACE_CONFIRMED}) }}/>
        </main>
    )
}
