import React, {useState} from "react";
import {Link, useNavigate} from "react-router-dom";
import {useT} from "../i18n";
import {Ace, aceFor, inProgress, startRematch, statusText} from "../Utils/menu";
import {SavedGame} from "../Utils/savedGame";
import {Loading, useMinLoop} from "./Loaders/Loading";
import {useSavedGame} from "../Utils/useSavedGame";
import {REPLACE_CONFIRMED} from "./GameSetup";
import {ReplaceGameSheet} from "./ReplaceGameSheet";
import {SettingsMenu} from "./SettingsMenu";
import "./screens.css";

interface DealtProps {
    rank: string
    suit: string
    label: string
    tilt: number
    to?: string                 // a card that opens a screen is a link (dimmed and not a link when disabled); one that does something is a button
    onClick?: () => void
    disabled?: boolean
}

/** One playing card of the hand. Its corner and suit are decoration: the label is its name. */
const DealtCard = ({rank, suit, label, tilt, to, onClick, disabled}: DealtProps) => {
    const red = suit === '♥' || suit === '♦'
    const face = <>
        <em aria-hidden className={red ? 'red' : ''}>{rank}<br/>{suit}</em>
        <i aria-hidden className={red ? 'red' : ''}>{suit}</i>
        <b>{label}</b>
    </>
    const style = {'--r': `${tilt}deg`} as React.CSSProperties
    return to && !disabled
        ? <Link className={'pc'} to={to} style={style}>{face}</Link>
        : <button type={'button'} className={'pc'} style={style} onClick={onClick} disabled={disabled}>{face}</button>
}

/** The main menu: four cards dealt on the table (Resume or Rematch, New game, History, Statistics), what the game
 *  stands at, and Players and Rules. A game in progress is kept as abandoned when a new one is started, and it says so. */
export const Home = () => {
    const navigate = useNavigate()
    const {t} = useT()
    const {state, reload} = useSavedGame()
    const [asking, setAsking] = useState<SavedGame | null>(null)
    const [busy, setBusy] = useState(false)
    const [failed, setFailed] = useState(false)
    const game = state.status === 'ready' ? state.game : null
    const ace: Ace = aceFor(game)
    const noGame = state.status === 'ready' && !game // nothing to show statistics of yet
    const loading = useMinLoop(state.status === 'loading')

    const onNew = () => {
        if (inProgress(game)) setAsking(game)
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
        }
    }

    return (
        <main className={'scr menuScr'}>
            <SettingsMenu className={'smCorner'}/>
            <div className={'brand'}>
                <h2>♠ WHIST</h2>
                <p className={'sub'}>{t('menu.pick')}</p>
            </div>
            <div className={'scroll'}>
                {loading && <Loading/>}
                {!loading && <div className={'hand'}>
                    {ace === 'resume'
                        ? <DealtCard rank={'A'} suit={'♠'} label={t('menu.resume')} tilt={-4} to={`/game/${game!.id}`}/>
                        : <DealtCard rank={'A'} suit={'♠'} label={t('menu.rematch')} tilt={-4} onClick={onRematch} disabled={ace === 'none' || busy}/>}
                    <DealtCard rank={'K'} suit={'♥'} label={t('home.newGame')} tilt={4} onClick={onNew}/>
                    <DealtCard rank={'Q'} suit={'♣'} label={t('menu.history')} tilt={3} to={'/history'}/>
                    <DealtCard rank={'J'} suit={'♦'} label={t('nav.stats')} tilt={-3} to={'/stats'} disabled={noGame}/>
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
