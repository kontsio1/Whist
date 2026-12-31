import React, {useEffect, useRef, useState} from "react";
import {Link} from "react-router-dom";
import {
    abandonGame, anonymisePlayer, deleteGame, deletePlayer, GameDetail, GameSummary, getDeleteImpact, getPlayerGames, messageOf, PlayerSummary,
} from "../../Utils/gamesApi";
import {displayName, rich, t, useT} from "../../i18n";
import {BottomSheet} from "./BottomSheet";
import {Loading, useMinLoop} from "../Loaders/Loading";
import {gameDate, plural, STATUS_LABEL} from "./format";

// The confirmation steps of "Whist - Delete and anonymise". Each says what will go, none can be undone, and the
// safe choice is the main (first, focused) button. There are no logins: a confirmation is all that stands in the way.

type SheetGame = Pick<GameDetail, 'id' | 'status' | 'startedAt'> & { players: { name: string }[], roundsPlayed: number }

/** What a game looks like in "Delete this game?": from a past game's detail or from a list summary. */
export const sheetGameOf = (g: GameDetail | GameSummary): SheetGame => ({
    id: g.id, status: g.status, startedAt: g.startedAt, players: g.players,
    roundsPlayed: 'roundsPlayed' in g ? g.roundsPlayed
        : g.rounds.filter(r => r.entries.every(e => e.calls !== null && e.tricks !== null)).length,
})

const names = (list: { name: string }[]) => list.map(p => displayName(p.name)).join(', ')

// ---------------------------------------------------------------- delete game

interface DeleteGameProps {
    game: SheetGame
    onClose: () => void
    onDeleted: () => void
    onAbandoned: () => void // the game being played was set aside; the person can now delete it
}

export const DeleteGameSheet = ({game, onClose, onDeleted, onAbandoned}: DeleteGameProps) => {
    useT()
    const keepRef = useRef<HTMLButtonElement>(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')

    const abandon = async () => {
        setBusy(true); setError('')
        try { await abandonGame(game.id); onAbandoned() } catch (e) {
            setError(messageOf(e, t('sheet.abandonFailed'))); setBusy(false)
        }
    }
    if (game.status === 'in_progress') {
        return (
            <BottomSheet title={t('sheet.beingPlayed')} onClose={onClose} initialFocusRef={keepRef} alert>
                <h2>{t('sheet.beingPlayed')}</h2>
                <p>{t('sheet.noDeleteWhilePlaying')}</p>
                {error && <div className={'hMsg'} role={'alert'}>{error}</div>}
                <button className={'btn sec'} onClick={abandon} disabled={busy}>{t('sheet.abandonGame')}</button>
                <button ref={keepRef} className={'btn pri'} onClick={onClose}>{t('sheet.keepPlaying')}</button>
            </BottomSheet>
        )
    }

    const remove = async () => {
        setBusy(true); setError('')
        try { await deleteGame(game.id); onDeleted() } catch (e) {
            setError(messageOf(e, t('sheet.deleteFailed'))); setBusy(false)
        }
    }
    return (
        <BottomSheet title={t('sheet.deleteGameTitle')} onClose={onClose} initialFocusRef={keepRef} alert>
            <h2>{t('sheet.deleteGameTitle')}</h2>
            <p>{gameDate(game.startedAt)} · {names(game.players)}<br/>{t('sheet.roundsPlayedStatus', {count: game.roundsPlayed, status: STATUS_LABEL[game.status].toLowerCase()})}</p>
            <p>{rich(t('sheet.deleteGameBody'))}</p>
            {error && <div className={'hMsg'} role={'alert'}>{error}</div>}
            <button ref={keepRef} className={'btn pri'} onClick={onClose}>{t('sheet.keepGame')}</button>
            <button className={'btn danger'} onClick={remove} disabled={busy}>{t('past.deleteGame')}</button>
        </BottomSheet>
    )
}

// ---------------------------------------------------------------- anonymise

export const AnonymiseSheet = ({player, onClose, onDone}: { player: PlayerSummary, onClose: () => void, onDone: () => void }) => {
    useT()
    const keepRef = useRef<HTMLButtonElement>(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const go = async () => {
        setBusy(true); setError('')
        try { await anonymisePlayer(player.id); onDone() } catch (e) {
            setError(messageOf(e, t('sheet.anonFailed'))); setBusy(false)
        }
    }
    return (
        <BottomSheet title={t('sheet.anonTitle', {name: displayName(player.name)})} onClose={onClose} initialFocusRef={keepRef} alert>
            <h2>{t('sheet.anonTitle', {name: displayName(player.name)})}</h2>
            <p>{rich(t('sheet.anonBody1', {name: displayName(player.name), label: t('player.former', {n: player.id})}))}</p>
            <p>{rich(t('sheet.anonKeep', {count: player.gamesPlayed}) + t('sheet.anonTail'))}</p>
            {error && <div className={'hMsg'} role={'alert'}>{error}</div>}
            <button ref={keepRef} className={'btn pri'} onClick={onClose}>{t('sheet.keepName')}</button>
            <button className={'btn danger'} onClick={go} disabled={busy}>{t('sheet.anonymise')}</button>
        </BottomSheet>
    )
}

// ---------------------------------------------------------------- delete player (two sheets)

interface DeletePlayerProps {
    player: PlayerSummary
    onClose: () => void
    onAnonymise: () => void // "Anonymise instead"
    onDeleted: () => void
}

type Impact = { games: number, inProgress: boolean, list: GameSummary[] }

/** Delete player: the first sheet offers to anonymise instead; with games, a second sheet lists them and needs a tick. */
export const DeletePlayerSheets = ({player, onClose, onAnonymise, onDeleted}: DeletePlayerProps) => {
    useT()
    const pname = displayName(player.name)
    const mainRef = useRef<HTMLButtonElement>(null)
    const [impact, setImpact] = useState<Impact | 'loading' | 'error'>('loading')
    const [step, setStep] = useState<1 | 2>(1)
    const [ticked, setTicked] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')

    useEffect(() => {
        let alive = true
        Promise.all([getDeleteImpact(player.id), getPlayerGames(player.id, 100)])
            .then(([i, page]) => alive && setImpact({...i, list: page.games}))
            .catch(() => alive && setImpact('error'))
        return () => { alive = false }
    }, [player.id])

    const hold = useMinLoop(impact === 'loading')
    const remove = async (games: number) => {
        setBusy(true); setError('')
        try { await deletePlayer(player.id, games); onDeleted() } catch (e) {
            setError(messageOf(e, t('sheet.deletePlayerFailed'))); setBusy(false)
        }
    }

    if (hold || impact === 'loading' || impact === 'error') {
        return (
            <BottomSheet title={t('sheet.deletePlayerTitle', {name: pname})} onClose={onClose} initialFocusRef={mainRef} alert>
                <h2>{t('sheet.deletePlayerTitle', {name: pname})}</h2>
                {hold || impact === 'loading' ? <Loading/> : <p>{t('sheet.noServerNoDelete')}</p>}
                <button ref={mainRef} className={'btn pri'} onClick={onClose}>{t('common.cancel')}</button>
            </BottomSheet>
        )
    }
    if (impact.inProgress) {
        return (
            <BottomSheet title={t('sheet.playingNow', {name: pname})} onClose={onClose} initialFocusRef={mainRef} alert>
                <h2>{t('sheet.playingNow', {name: pname})}</h2>
                <p>{t('sheet.playingNowText')}</p>
                <Link className={'btn sec'} to={'/game'}><span>{t('sheet.openThatGame')}</span></Link>
                <button ref={mainRef} className={'btn pri'} onClick={onClose}>{t('common.ok')}</button>
            </BottomSheet>
        )
    }
    const k = impact.games
    if (step === 1) {
        return (
            <BottomSheet title={t('sheet.deletePlayerTitle', {name: pname})} onClose={onClose} initialFocusRef={mainRef} alert>
                <h2>{t('sheet.deletePlayerTitle', {name: pname})}</h2>
                <p>{!player.anonymised && rich(t('sheet.anonymiseInstead'))}
                    {k > 0 ? rich(t('sheet.deleteAlso', {count: k, name: pname})) : rich(t('sheet.noGames', {name: pname}))}</p>
                {error && <div className={'hMsg'} role={'alert'}>{error}</div>}
                {!player.anonymised && <button ref={mainRef} className={'btn pri'} onClick={onAnonymise}>{t('sheet.anonymiseInsteadBtn')}</button>}
                <button className={`btn sec redText`} disabled={busy} onClick={() => k > 0 ? setStep(2) : remove(0)}>
                    {k > 0 ? t('sheet.continueDelete') : t('sheet.deletePlayer')}
                </button>
                <button ref={player.anonymised ? mainRef : undefined} className={'btn'} onClick={onClose}>{t('common.cancel')}</button>
            </BottomSheet>
        )
    }
    const others = Array.from(new Set(impact.list.flatMap(g => g.players).filter(p => p.playerId !== player.id).map(p => p.name)))
    return (
        <BottomSheet title={t('sheet.willBeDeleted', {count: k})} onClose={onClose} initialFocusRef={mainRef} alert>
            <h2>{t('sheet.willBeDeleted', {count: k})}</h2>
            <ul className={'hList'}>
                {impact.list.slice(0, 4).map(g => (
                    <li key={g.id}>{t('sheet.listItem', {date: gameDate(g.startedAt), players: plural(g.playerCount, 'player'), status: STATUS_LABEL[g.status].toLowerCase()})}</li>
                ))}
                {k > 4 && <li>{t('sheet.andMore', {n: k - 4})}</li>}
            </ul>
            <div className={'hMsg'}>
                {others.length > 0 ? t('sheet.othersLose', {count: k, names: others.map(displayName).join(', ')}) : null}
                {t('sheet.cantUndo')}
            </div>
            <label className={'hCheck'}><input type={'checkbox'} checked={ticked} onChange={e => setTicked(e.target.checked)}/>
                {t('sheet.understand', {count: k})}</label>
            {error && <div className={'hMsg'} role={'alert'}>{error}</div>}
            <button ref={mainRef} className={'btn pri'} onClick={onClose}>{t('sheet.keepEverything')}</button>
            <button className={'btn danger'} disabled={!ticked || busy} onClick={() => remove(k)}>{t('sheet.deleteAndGames', {count: k, name: pname})}</button>
        </BottomSheet>
    )
}
