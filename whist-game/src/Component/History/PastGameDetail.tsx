import React, {useCallback, useEffect, useState} from "react";
import {Link, useNavigate} from "react-router-dom";
import {Modal, ModalContent, ModalOverlay} from "@chakra-ui/react";
import {createGame, GameDetail, getGame, getGames, resumeGame} from "../../Utils/gamesApi";
import {LoadProblem, problemOf, useGameId} from "../../Utils/useGameId";
import {dateText, rematchDealerSeat, resultText, roundsPlayedIn, STATUS_LABEL} from "../../Utils/pastGames";
import {ranks} from "../GameScreen/gameSheet";
import {SeatAvatar} from "../screenParts";
import "../screens.css";
import "./history.css";

type Load = { status: 'loading' } | { status: 'error', problem: LoadProblem } | { status: 'ready', game: GameDetail }

/** The scoresheet of a saved game, read only: names and totals stay put, the rounds scroll. */
const Scoresheet = ({game}: { game: GameDetail }) => {
    const n = game.players.length
    const totals = game.players.map(p => p.totalScore)
    const place = ranks(totals)
    const anyScore = totals.some(t => t > 0)
    return (
        <>
            <div className={'gr ph'} style={{'--n': n} as React.CSSProperties}>
                <span/>
                {game.players.map(p => (
                    <div className={'pl'} key={p.seat}><SeatAvatar name={p.name} seat={p.seat - 1}/><span>{p.name}</span></div>
                ))}
            </div>
            <div className={'grid'} aria-label={'Rounds'}>
                {game.rounds.map(r => (
                    <div className={'gr'} style={{'--n': n} as React.CSSProperties} key={r.roundNo}>
                        <div className={'rn'}>{r.cards}<small>R{r.roundNo}</small></div>
                        {game.players.map(p => {
                            const e = r.entries.find(x => x.seat === p.seat)
                            const dealer = r.dealerSeat === p.seat ? ' d' : ''
                            if (!e || (e.calls === null && e.tricks === null)) return <div className={`c${dealer}`} key={p.seat}/>
                            const done = e.calls !== null && e.tricks !== null
                            return (
                                <div key={p.seat} className={`c ${done ? (e.calls === e.tricks ? 'hit' : 'miss') : ''}${dealer}`}
                                     aria-label={`round ${r.roundNo}, ${p.name}: called ${e.calls ?? 'nothing'}, won ${e.tricks ?? 'nothing'}`}>
                                    {done ? e.score : ''}<small>{e.calls ?? '–'}/{e.tricks ?? '–'}</small>
                                </div>
                            )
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

/** "Keep it as abandoned" sheet: another game is in progress and this action replaces it. */
const KeepSheet = ({title, text, action, onGo, onCancel}: { title: string, text: string, action: string, onGo: () => void, onCancel: () => void }) => (
    <Modal isOpen onClose={onCancel} isCentered={false}>
        <ModalOverlay bg={'rgba(16,11,0,.55)'}/>
        <ModalContent className={'sheetBox'} role={'alertdialog'} aria-labelledby={'keepTitle'} aria-describedby={'keepText'}
                      sx={{position: 'fixed', top: 'auto', bottom: 0, left: 0, right: 0, m: '0 auto', w: '100%', maxW: '30rem', borderRadius: '22px 22px 0 0', boxShadow: 'none', p: '16px'}}>
            <h2 id={'keepTitle'}>{title}</h2>
            <p id={'keepText'} className={'sub'}>{text}</p>
            <button className={'btn pri'} onClick={onGo}>{action}</button>
            <button className={'btn sec'} onClick={onCancel}>Cancel</button>
        </ModalContent>
    </Modal>
)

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

    // another game in progress is kept as abandoned: say so first (the newest game is the one in progress, when there is one)
    const start = async (kind: 'resume' | 'rematch', game: GameDetail) => {
        setFailed(null)
        try {
            const newest = (await getGames(1)).games[0]
            if (newest && newest.status === 'in_progress' && newest.id !== game.id) setAsking(kind)
            else await act(kind, game)
        } catch (e) {
            console.error(e)
            setFailed('Could not reach the server. Try again.')
        }
    }

    const back = <Link to={'/history'} className={'ib'} aria-label={'Back to past games'}>&#8249;</Link>
    if (load.status !== 'ready') {
        return (
            <main className={'scr'}>
                <div className={'pgBar'}>{back}<div className={'ttl'}><b>Past game</b></div><span/></div>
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
                <span/>
            </div>
            <Scoresheet game={game}/>
            <div className={'foot pgFoot'}>
                {failed && <p className={'err'} role={'alert'}>{failed}</p>}
                {finished
                    ? <button className={'btn pri'} disabled={busy} onClick={() => start('rematch', game)}>Rematch</button>
                    : <button className={'btn pri'} disabled={busy} onClick={() => start('resume', game)}>Resume</button>}
                {/* Reserved for task c (Edit, Delete game): the place is here, below Resume or Rematch, with no behaviour yet. */}
                <div className={'pgManage'} data-slot={'game-management'}/>
            </div>
            {asking && (
                <KeepSheet
                    title={asking === 'resume' ? 'Resume this game?' : 'Start the rematch?'}
                    text={`${asking === 'resume' ? `It continues at round ${roundsPlayedIn(game) + 1} of ${game.rounds.length}. ` : ''}The game in progress is kept as abandoned. Nothing is erased.`}
                    action={asking === 'resume' ? 'Resume this game' : 'Start the rematch'}
                    onGo={() => act(asking, game)} onCancel={() => setAsking(null)}/>
            )}
        </main>
    )
}
