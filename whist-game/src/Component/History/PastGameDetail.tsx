import React, {useCallback, useEffect, useState} from "react";
import {Link, useNavigate} from "react-router-dom";
import {createGame, GameDetail, getGame, getGames, resumeGame} from "../../Utils/gamesApi";
import {DeleteGameSheet, sheetGameOf} from "./ConfirmSheets";
import {SeatSheet} from "./SeatSheet";
import {LoadProblem, problemOf, useGameId} from "../../Utils/useGameId";
import {dateText, rematchDealerSeat, resultText, roundsPlayedIn, STATUS_LABEL} from "../../Utils/pastGames";
import {ranks} from "../GameScreen/gameSheet";
import {ReplaceGameSheet} from "../ReplaceGameSheet";
import {SeatAvatar} from "../screenParts";
import "../screens.css";
import "./history.css";
import {SettingsMenu} from "../SettingsMenu";

type Load = { status: 'loading' } | { status: 'error', problem: LoadProblem } | { status: 'ready', game: GameDetail }

interface ScoresheetProps {
    game: GameDetail
    editing: boolean                      // in edit mode a round opens the Edit-a-round screen and a name opens "Who sat here?"
    onRound: (roundNo: number) => void
    onSeat: (seat: number) => void
}

/** The scoresheet of a saved game: names and totals stay put, the rounds scroll. Read only, until the game is being edited. */
const Scoresheet = ({game, editing, onRound, onSeat}: ScoresheetProps) => {
    const n = game.players.length
    const totals = game.players.map(p => p.totalScore)
    const place = ranks(totals)
    const anyScore = totals.some(t => t > 0)
    return (
        <>
            <div className={'gr ph'} style={{'--n': n} as React.CSSProperties}>
                <span/>
                {game.players.map(p => editing
                    ? <button className={'pl'} key={p.seat} onClick={() => onSeat(p.seat)} aria-label={`Who sat here? ${p.name}`}><SeatAvatar name={p.name} seat={p.seat - 1}/><span>{p.name}</span></button>
                    : <Link className={'pl'} key={p.seat} to={`/players/${p.playerId}`} aria-label={`${p.name}'s page`}><SeatAvatar name={p.name} seat={p.seat - 1}/><span>{p.name}</span></Link>)}
            </div>
            <div className={'grid'} aria-label={'Rounds'}>
                {game.rounds.map(r => (
                    <div className={'gr'} style={{'--n': n} as React.CSSProperties} key={r.roundNo}>
                        <div className={'rn'}>{r.cards}<small>R{r.roundNo}</small></div>
                        {game.players.map(p => {
                            const e = r.entries.find(x => x.seat === p.seat)
                            const dealer = r.dealerSeat === p.seat ? ' d' : ''
                            const empty = !e || (e.calls === null && e.tricks === null)
                            const done = !empty && e.calls !== null && e.tricks !== null
                            const label = empty ? `round ${r.roundNo}, ${p.name}: nothing entered` : `round ${r.roundNo}, ${p.name}: called ${e.calls ?? 'nothing'}, won ${e.tricks ?? 'nothing'}`
                            const cls = `c ${done ? (e.calls === e.tricks ? 'hit' : 'miss') : ''}${dealer}`
                            const content = empty ? null : <>{done ? e.score : ''}<small>{e.calls ?? '–'}/{e.tricks ?? '–'}</small></>
                            if (editing) return <button key={p.seat} className={cls} aria-label={`Edit ${label}`} onClick={() => onRound(r.roundNo)}>{content}</button>
                            if (empty) return <div className={`c${dealer}`} key={p.seat}/>
                            return <div key={p.seat} className={cls} aria-label={label}>{content}</div>
                        })}
                    </div>
                ))}
            </div>
            <div className={'gr tot'} style={{'--n': n} as React.CSSProperties}>
                <span/>
                {totals.map((t, i) => (
                    <div key={i} className={place[i] === 1 && (anyScore || game.status === 'finished') ? 'w' : ''} aria-label={`${game.players[i].name}: ${t} points, place ${place[i]}`}>
                        {t}<small>#{place[i]}</small>
                    </div>
                ))}
            </div>
        </>
    )
}

/** One past game: its scoresheet (a finished game opens on it with the winner highlighted), Resume for an unfinished
 *  game, Rematch for a finished one. */
export const PastGameDetail = () => {
    const gameId = useGameId()
    const navigate = useNavigate()
    const [load, setLoad] = useState<Load>({status: 'loading'})
    const [attempt, setAttempt] = useState(0)
    const [asking, setAsking] = useState<'resume' | 'rematch' | null>(null)
    const [busy, setBusy] = useState(false)
    const [failed, setFailed] = useState<string | null>(null)
    const [editing, setEditing] = useState(false)
    const [deleting, setDeleting] = useState(false)
    const [seat, setSeat] = useState<number | null>(null)

    useEffect(() => {
        if (gameId === null) { setLoad({status: 'error', problem: 'missing'}); return }
        let alive = true
        setLoad({status: 'loading'})
        getGame(gameId)
            .then(game => alive && setLoad({status: 'ready', game}))
            .catch(e => alive && setLoad({status: 'error', problem: problemOf(e)}))
        return () => { alive = false }
    }, [gameId, attempt])

    const act = useCallback(async (kind: 'resume' | 'rematch', game: GameDetail) => {
        setAsking(null); setBusy(true); setFailed(null)
        try {
            const next = kind === 'resume' ? await resumeGame(game.id) : await createGame(game.players.map(p => p.playerId), rematchDealerSeat(game))
            navigate(`/game/${next.id}`)
        } catch (e) {
            console.error(e)
            setFailed(kind === 'resume' ? 'Could not resume the game. Try again.' : 'Could not start the rematch. Try again.')
            setBusy(false)
        }
    }, [navigate])

    // another game in progress is kept as abandoned: say so first
    const start = async (kind: 'resume' | 'rematch', game: GameDetail) => {
        if (busy) return // a second tap while the first is still working must not start a second game
        setFailed(null); setBusy(true)
        try {
            const live = (await getGames(1, 0, 'in_progress')).games[0]
            if (live && live.id !== game.id) { setAsking(kind); setBusy(false) }
            else await act(kind, game)
        } catch (e) {
            console.error(e)
            setFailed('Could not reach the server. Try again.')
            setBusy(false)
        }
    }

    const back = <Link to={'/history'} className={'ib'} aria-label={'Back to past games'}>&#8249;</Link>
    if (load.status !== 'ready') {
        return (
            <main className={'scr'}>
                <div className={'pgBar'}>{back}<div className={'ttl'}><b>Past game</b></div><SettingsMenu/></div>
                {load.status === 'loading'
                    ? <div className={'empty'} role={'status'} aria-busy>Loading the game…</div>
                    : (
                        <div className={'empty'} role={'alert'}>
                            <b>{load.problem === 'missing' ? 'That game was not found' : 'Can’t load this game'}</b>
                            {load.problem === 'missing' ? 'It may have been deleted.' : 'Check your connection. Nothing is lost.'}
                            {load.problem === 'unreachable' && <button className={'btn pri'} onClick={() => setAttempt(a => a + 1)}>Try again</button>}
                            <Link className={'btn sec'} to={'/history'}>All past games</Link>
                        </div>
                    )}
            </main>
        )
    }

    const {game} = load
    const result = resultText(game.status, game.players)
    const finished = game.status === 'finished'
    return (
        <main className={'scr'}>
            <div className={'pgBar'}>
                {back}
                <div className={'ttl'}>
                    <b>{dateText(game.startedAt)}</b>
                    <span>{STATUS_LABEL[game.status]}{result ? ` · ${result.text} · ${result.points}` : ''}</span>
                </div>
                <SettingsMenu/>
            </div>
            {editing && <div className={'editNote'} role={'status'}>Tap a round to correct it, or a name to change who sat there.</div>}
            <Scoresheet game={game} editing={editing} onRound={n => navigate(`/history/${game.id}/rounds/${n}/edit`)} onSeat={setSeat}/>
            <div className={'foot pgFoot'}>
                {failed && <p className={'err'} role={'alert'}>{failed}</p>}
                {editing
                    ? <button className={'btn pri'} onClick={() => setEditing(false)}>Done editing</button>
                    : finished
                        ? <button className={'btn pri'} disabled={busy} onClick={() => start('rematch', game)}>Rematch</button>
                        : <button className={'btn pri'} disabled={busy} onClick={() => start('resume', game)}>Resume</button>}
                <div className={'pgManage'} data-slot={'game-management'}>
                    {!editing && <button className={'btn sec'} onClick={() => setEditing(true)}>Edit</button>}
                    <button className={'quiet'} onClick={() => setDeleting(true)}>Delete game</button>
                </div>
            </div>
            <ReplaceGameSheet
                open={asking !== null} game={null}
                title={asking === 'rematch' ? 'Start the rematch?' : 'Resume this game?'}
                text={`${asking === 'resume' ? `It continues at round ${roundsPlayedIn(game) + 1} of ${game.rounds.length}. ` : ''}The game in progress is kept as abandoned. Nothing is erased.`}
                backLabel={'Cancel'} startLabel={asking === 'rematch' ? 'Start the rematch' : 'Resume this game'}
                onBack={() => setAsking(null)} onStart={() => asking && act(asking, game)}/>
            {deleting && <DeleteGameSheet game={sheetGameOf(game)} onClose={() => setDeleting(false)} onDeleted={() => navigate('/history', {replace: true})}
                                          onAbandoned={() => { setDeleting(false); setAttempt(a => a + 1) }}/>}
            {seat !== null && <SeatSheet game={game} seat={seat} onClose={() => setSeat(null)} onChanged={g => { setLoad({status: 'ready', game: g}); setSeat(null) }}/>}
        </main>
    )
}
