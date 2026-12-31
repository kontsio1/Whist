import React, {useCallback, useEffect, useState} from "react";
import {Link, useNavigate} from "react-router-dom";
import {createGame, GameDetail, getGame, getGames, resumeGame} from "../../Utils/gamesApi";
import {DeleteGameSheet, sheetGameOf} from "./ConfirmSheets";
import {SeatSheet} from "./SeatSheet";
import {Loading, useMinLoop} from "../Loaders/Loading";
import {LoadProblem, problemOf, useGameId} from "../../Utils/useGameId";
import {dateText, rematchDealerSeat, resultText, roundsPlayedIn, STATUS_LABEL} from "../../Utils/pastGames";
import {ranks} from "../GameScreen/gameSheet";
import {ReplaceGameSheet} from "../ReplaceGameSheet";
import {displayName, t, useT} from "../../i18n";
import {SeatAvatar} from "../screenParts";
import "../screens.css";
import "./history.css";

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
    const anyScore = totals.some(x => x > 0)
    return (
        <>
            <div className={'gr ph'} style={{'--n': n} as React.CSSProperties}>
                <span/>
                {game.players.map(p => editing
                    ? <button className={'pl'} key={p.seat} onClick={() => onSeat(p.seat)} aria-label={t('past.whoSatAria', {name: displayName(p.name)})}><SeatAvatar name={displayName(p.name)} seat={p.seat - 1}/><span>{displayName(p.name)}</span></button>
                    : <Link className={'pl'} key={p.seat} to={`/players/${p.playerId}`} aria-label={t('past.playerPage', {name: displayName(p.name)})}><SeatAvatar name={displayName(p.name)} seat={p.seat - 1}/><span>{displayName(p.name)}</span></Link>)}
            </div>
            <div className={'grid'} aria-label={t('past.rounds')}>
                {game.rounds.map(r => (
                    <div className={'gr'} style={{'--n': n} as React.CSSProperties} key={r.roundNo}>
                        <div className={'rn'}>{r.cards}<small>{t('game.roundShort', {round: r.roundNo})}</small></div>
                        {game.players.map(p => {
                            const e = r.entries.find(x => x.seat === p.seat)
                            const dealer = r.dealerSeat === p.seat ? ' d' : ''
                            const empty = !e || (e.calls === null && e.tricks === null)
                            const done = !empty && e.calls !== null && e.tricks !== null
                            const label = empty ? t('past.cellEmpty', {round: r.roundNo, name: displayName(p.name)}) : t('past.cellLine', {round: r.roundNo, name: displayName(p.name), call: e.calls ?? t('past.nothing'), won: e.tricks ?? t('past.nothing')})
                            const cls = `c ${done ? (e.calls === e.tricks ? 'hit' : 'miss') : ''}${dealer}`
                            const content = empty ? null : <>{done ? e.score : ''}<small>{e.calls ?? '–'}/{e.tricks ?? '–'}</small></>
                            if (editing) return <button key={p.seat} className={cls} aria-label={t('past.editLabel', {label})} onClick={() => onRound(r.roundNo)}>{content}</button>
                            if (empty) return <div className={`c${dealer}`} key={p.seat}/>
                            return <div key={p.seat} className={cls} aria-label={label}>{content}</div>
                        })}
                    </div>
                ))}
            </div>
            <div className={'gr tot'} style={{'--n': n} as React.CSSProperties}>
                <span/>
                {totals.map((tot, i) => (
                    <div key={i} className={place[i] === 1 && (anyScore || game.status === 'finished') ? 'w' : ''} aria-label={t('past.totalAria', {name: displayName(game.players[i].name), total: tot, place: place[i]})}>
                        {tot}<small>#{place[i]}</small>
                    </div>
                ))}
            </div>
        </>
    )
}

/** One past game: its scoresheet (a finished game opens on it with the winner highlighted), Resume for an unfinished
 *  game, Rematch for a finished one. */
export const PastGameDetail = () => {
    const {t} = useT()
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
            setFailed(kind === 'resume' ? t('past.resumeFailed') : t('past.rematchFailed'))
            setBusy(false)
        }
    }, [navigate, t])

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
            setFailed(t('past.unreachable'))
            setBusy(false)
        }
    }

    const hold = useMinLoop(load.status === 'loading')
    const back = <Link to={'/history'} className={'ib'} aria-label={t('past.backAria')}>&#8249;</Link>
    if (hold || load.status !== 'ready') {
        const failedLoad = !hold && load.status === 'error' ? load : null
        return (
            <main className={'scr'}>
                <div className={'pgBar'}>{back}<div className={'ttl'}><b>{t('past.title')}</b></div><span/></div>
                {!failedLoad
                    ? <div className={'empty'}><Loading/></div>
                    : (
                        <div className={'empty'} role={'alert'}>
                            <b>{failedLoad.problem === 'missing' ? t('past.notFound') : t('past.cantLoadGame')}</b>
                            {failedLoad.problem === 'missing' ? t('past.mayBeDeleted') : t('hist.checkConn')}
                            {failedLoad.problem === 'unreachable' && <button className={'btn pri'} onClick={() => setAttempt(a => a + 1)}>{t('common.tryAgain')}</button>}
                            <Link className={'btn sec'} to={'/history'}>{t('past.allGames')}</Link>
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
                <span/>
            </div>
            {editing && <div className={'editNote'} role={'status'}>{t('past.editNote')}</div>}
            <Scoresheet game={game} editing={editing} onRound={n => navigate(`/history/${game.id}/rounds/${n}/edit`)} onSeat={setSeat}/>
            <div className={'foot pgFoot'}>
                {failed && <p className={'err'} role={'alert'}>{failed}</p>}
                {editing
                    ? <button className={'btn pri'} onClick={() => setEditing(false)}>{t('past.doneEditing')}</button>
                    : finished
                        ? <button className={'btn pri'} disabled={busy} onClick={() => start('rematch', game)}>{t('past.rematch')}</button>
                        : <button className={'btn pri'} disabled={busy} onClick={() => start('resume', game)}>{t('past.resume')}</button>}
                <div className={'pgManage'} data-slot={'game-management'}>
                    {!editing && <button className={'btn sec'} onClick={() => setEditing(true)}>{t('past.edit')}</button>}
                    <button className={'quiet'} onClick={() => setDeleting(true)}>{t('past.deleteGame')}</button>
                </div>
            </div>
            <ReplaceGameSheet
                open={asking !== null} game={null}
                title={asking === 'rematch' ? t('past.askRematch') : t('past.askResume')}
                text={`${asking === 'resume' ? t('past.continuesAt', {round: roundsPlayedIn(game) + 1, total: game.rounds.length}) : ''}${t('past.keptAbandoned')}`}
                backLabel={t('common.cancel')} startLabel={asking === 'rematch' ? t('past.startRematch') : t('past.resumeThis')}
                onBack={() => setAsking(null)} onStart={() => asking && act(asking, game)}/>
            {deleting && <DeleteGameSheet game={sheetGameOf(game)} onClose={() => setDeleting(false)} onDeleted={() => navigate('/history', {replace: true})}
                                          onAbandoned={() => { setDeleting(false); setAttempt(a => a + 1) }}/>}
            {seat !== null && <SeatSheet game={game} seat={seat} onClose={() => setSeat(null)} onChanged={g => { setLoad({status: 'ready', game: g}); setSeat(null) }}/>}
        </main>
    )
}
