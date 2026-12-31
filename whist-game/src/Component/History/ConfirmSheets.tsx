import React, {useEffect, useRef, useState} from "react";
import {Link} from "react-router-dom";
import {
    abandonGame, anonymisePlayer, deleteGame, deletePlayer, GameDetail, GameSummary, getDeleteImpact, getPlayerGames, messageOf, PlayerSummary,
} from "../../Utils/gamesApi";
import {BottomSheet} from "./BottomSheet";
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

const names = (list: { name: string }[]) => list.map(p => p.name).join(', ')

// ---------------------------------------------------------------- delete game

interface DeleteGameProps {
    game: SheetGame
    onClose: () => void
    onDeleted: () => void
    onAbandoned: () => void // the game being played was set aside; the person can now delete it
}

export const DeleteGameSheet = ({game, onClose, onDeleted, onAbandoned}: DeleteGameProps) => {
    const keepRef = useRef<HTMLButtonElement>(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')

    const abandon = async () => {
        setBusy(true); setError('')
        try { await abandonGame(game.id); onAbandoned() } catch (e) {
            setError(messageOf(e, "Could not abandon the game. Check your connection and try again.")); setBusy(false)
        }
    }
    if (game.status === 'in_progress') {
        return (
            <BottomSheet title={'This game is being played'} onClose={onClose} initialFocusRef={keepRef} alert>
                <h2>This game is being played</h2>
                <p>It can't be deleted while it is in progress. Abandon it first: nothing is erased and it can be resumed later. Then you can delete it.</p>
                {error && <div className={'hMsg'} role={'alert'}>{error}</div>}
                <button className={'btn sec'} onClick={abandon} disabled={busy}>Abandon game</button>
                <button ref={keepRef} className={'btn pri'} onClick={onClose}>Keep playing it</button>
            </BottomSheet>
        )
    }

    const remove = async () => {
        setBusy(true); setError('')
        try { await deleteGame(game.id); onDeleted() } catch (e) {
            setError(messageOf(e, "Could not delete the game. Check your connection and try again.")); setBusy(false)
        }
    }
    return (
        <BottomSheet title={'Delete this game?'} onClose={onClose} initialFocusRef={keepRef} alert>
            <h2>Delete this game?</h2>
            <p>{gameDate(game.startedAt)} · {names(game.players)}<br/>{plural(game.roundsPlayed, 'round')} played, {STATUS_LABEL[game.status].toLowerCase()}.</p>
            <p>Its rounds, calls and tricks are removed, and it leaves every player's history and statistics. <b>This can't be undone.</b></p>
            {error && <div className={'hMsg'} role={'alert'}>{error}</div>}
            <button ref={keepRef} className={'btn pri'} onClick={onClose}>Keep the game</button>
            <button className={'btn danger'} onClick={remove} disabled={busy}>Delete game</button>
        </BottomSheet>
    )
}

// ---------------------------------------------------------------- anonymise

export const AnonymiseSheet = ({player, onClose, onDone}: { player: PlayerSummary, onClose: () => void, onDone: () => void }) => {
    const keepRef = useRef<HTMLButtonElement>(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const go = async () => {
        setBusy(true); setError('')
        try { await anonymisePlayer(player.id); onDone() } catch (e) {
            setError(messageOf(e, "Could not anonymise the player. Check your connection and try again.")); setBusy(false)
        }
    }
    return (
        <BottomSheet title={`Anonymise ${player.name}?`} onClose={onClose} initialFocusRef={keepRef} alert>
            <h2>Anonymise {player.name}?</h2>
            <p>The name <b>{player.name}</b> is replaced by <b>Former player {player.id}</b> everywhere.</p>
            <p>All {plural(player.gamesPlayed, 'game')} and every score stay. The name can be given to a new player. <b>This can't be undone.</b></p>
            {error && <div className={'hMsg'} role={'alert'}>{error}</div>}
            <button ref={keepRef} className={'btn pri'} onClick={onClose}>Keep the name</button>
            <button className={'btn danger'} onClick={go} disabled={busy}>Anonymise</button>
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

    const remove = async (games: number) => {
        setBusy(true); setError('')
        try { await deletePlayer(player.id, games); onDeleted() } catch (e) {
            setError(messageOf(e, "Could not delete the player. Check your connection and try again.")); setBusy(false)
        }
    }

    if (impact === 'loading' || impact === 'error') {
        return (
            <BottomSheet title={`Delete ${player.name}?`} onClose={onClose} initialFocusRef={mainRef} alert>
                <h2>Delete {player.name}?</h2>
                <p>{impact === 'loading' ? 'Counting their games…' : "Could not reach the server, so nothing can be deleted right now."}</p>
                <button ref={mainRef} className={'btn pri'} onClick={onClose}>Cancel</button>
            </BottomSheet>
        )
    }
    if (impact.inProgress) {
        return (
            <BottomSheet title={`${player.name} is playing now`} onClose={onClose} initialFocusRef={mainRef} alert>
                <h2>{player.name} is playing now</h2>
                <p>A player in the game in progress can't be deleted. Finish or abandon that game first.</p>
                <Link className={'btn sec'} to={'/game'}><span>Open that game</span></Link>
                <button ref={mainRef} className={'btn pri'} onClick={onClose}>OK</button>
            </BottomSheet>
        )
    }
    const k = impact.games
    if (step === 1) {
        return (
            <BottomSheet title={`Delete ${player.name}?`} onClose={onClose} initialFocusRef={mainRef} alert>
                <h2>Delete {player.name}?</h2>
                <p>{!player.anonymised && <>To remove only the name, <b>anonymise</b> instead: every game and score stays. </>}
                    {k > 0 ? <>Deleting also removes {player.name}'s <b>{plural(k, 'game')}</b>, for everyone who played in {k === 1 ? 'it' : 'them'}.</>
                        : <>{player.name} has no games. <b>This can't be undone.</b></>}</p>
                {error && <div className={'hMsg'} role={'alert'}>{error}</div>}
                {!player.anonymised && <button ref={mainRef} className={'btn pri'} onClick={onAnonymise}>Anonymise instead</button>}
                <button className={`btn sec redText`} disabled={busy} onClick={() => k > 0 ? setStep(2) : remove(0)}>
                    {k > 0 ? 'Continue to delete' : 'Delete player'}
                </button>
                <button ref={player.anonymised ? mainRef : undefined} className={'btn'} onClick={onClose}>Cancel</button>
            </BottomSheet>
        )
    }
    const others = Array.from(new Set(impact.list.flatMap(g => g.players).filter(p => p.playerId !== player.id).map(p => p.name)))
    return (
        <BottomSheet title={`${plural(k, 'game')} will be deleted`} onClose={onClose} initialFocusRef={mainRef} alert>
            <h2>{plural(k, 'game')} will be deleted</h2>
            <ul className={'hList'}>
                {impact.list.slice(0, 4).map(g => (
                    <li key={g.id}>{gameDate(g.startedAt)} ({plural(g.playerCount, 'player')}, {STATUS_LABEL[g.status].toLowerCase()})</li>
                ))}
                {k > 4 && <li>and {k - 4} more</li>}
            </ul>
            <div className={'hMsg'}>
                {others.length > 0 ? <>{others.join(', ')} also lose {k === 1 ? 'this game' : 'these games'} from their history and statistics. </> : null}
                This can't be undone.
            </div>
            <label className={'hCheck'}><input type={'checkbox'} checked={ticked} onChange={e => setTicked(e.target.checked)}/>
                I understand {plural(k, 'game')} will be deleted</label>
            {error && <div className={'hMsg'} role={'alert'}>{error}</div>}
            <button ref={mainRef} className={'btn pri'} onClick={onClose}>Keep everything</button>
            <button className={'btn danger'} disabled={!ticked || busy} onClick={() => remove(k)}>Delete {player.name} and {plural(k, 'game')}</button>
        </BottomSheet>
    )
}
