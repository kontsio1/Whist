import React, {useCallback, useEffect, useRef, useState} from "react";
import {Link, useNavigate, useParams} from "react-router-dom";
import {clearRound, GameDetail, getGame, messageOf, saveRound} from "../../Utils/gamesApi";
import {problemOf} from "../../Utils/useGameId";
import {Cell} from "../../Utils/gameRules";
import {SeatAvatar} from "../screenParts";
import {BottomSheet} from "./BottomSheet";
import {HistoryBar, LoadState} from "./parts";
import {gameDate, plural} from "./format";
import {draftIssues, draftOf, isComplete, leaderChange, pointsOf, RoundDraft, sameDraft, toEntries} from "./roundEdit";

type Kind = 'calls' | 'tricks'

const shown = (c: Cell) => typeof c === 'number' ? String(c) : '–'

/** The numbers 0 up to the cards dealt, on the dark sheet: purple for a call, teal for tricks won. */
const NumberSheet = ({title, kind, cards, value, onPick, onClose}:
                         { title: string, kind: Kind, cards: number, value: Cell, onPick: (n: number) => void, onClose: () => void }) => (
    <BottomSheet title={title} onClose={onClose} dark>
        <div className={'hNumTitle'}>{title}</div>
        <div className={'hNums'}>
            {Array.from({length: cards + 1}, (_, n) => (
                <button key={n} className={`hNum ${kind === 'tricks' ? 'won' : ''} ${n === value ? 'on' : ''}`} aria-pressed={n === value}
                        aria-label={`${kind === 'calls' ? 'Call' : 'Won'} ${n}`} onClick={() => onPick(n)}>{n}</button>
            ))}
        </div>
    </BottomSheet>
)

/** Edit one round of any game (a finished one too): its calls and tricks, under the rules of live play. Nothing is
 *  saved until Save round; the server checks the same rules and saves the whole round or nothing. */
export const EditRound = () => {
    const {gameId: gp, roundNo: rp} = useParams()
    const gameId = gp !== undefined && /^[1-9]\d{0,9}$/.test(gp) ? Number(gp) : null
    const roundNo = rp !== undefined && /^[1-9]\d{0,9}$/.test(rp) ? Number(rp) : null
    const navigate = useNavigate()
    const [game, setGame] = useState<GameDetail | 'loading' | 'error' | 'missing'>('loading')
    const [draft, setDraft] = useState<RoundDraft | null>(null)
    const [picking, setPicking] = useState<{ kind: Kind, seat: number } | null>(null)
    const [clearing, setClearing] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const keepRef = useRef<HTMLButtonElement>(null)

    const load = useCallback(() => {
        if (gameId === null || roundNo === null) return setGame('missing')
        setGame('loading')
        getGame(gameId).then(g => {
            if (!g.rounds.some(r => r.roundNo === roundNo)) return setGame('missing')
            setDraft(draftOf(g, roundNo)); setGame(g)
        }, e => setGame(problemOf(e) === 'missing' ? 'missing' : 'error'))
    }, [gameId, roundNo])
    useEffect(load, [load])

    const back = `/history/${gameId}`
    if (game === 'missing') {
        return (
            <main className={'scr hist'}><HistoryBar title={'Edit a round'} back={'/players'}/>
                <div className={'hEmpty'}><b>No such round</b>The game or the round does not exist (it may have been deleted).
                    <Link className={'btn pri'} to={'/players'}><span>Players</span></Link></div></main>
        )
    }
    if (typeof game === 'string' || draft === null || roundNo === null) {
        return <main className={'scr hist'}><HistoryBar title={'Edit a round'} back={back}/><LoadState state={game === 'error' ? 'error' : 'loading'} retry={load} what={'the round'}/></main>
    }

    const round = game.rounds.find(r => r.roundNo === roundNo)!
    const original = draftOf(game, roundNo)
    const issues = draftIssues(round.cards, draft)
    const complete = isComplete(draft)
    const changed = !sameDraft(draft, original)
    const problems = [issues.calls, issues.tricks].filter(Boolean) as string[]
    const change = complete && problems.length === 0 && changed ? leaderChange(game, roundNo, draft) : null
    const dealer = game.players.find(p => p.seat === round.dealerSeat)

    const set = (kind: Kind, i: number, value: number) => setDraft(d => d && ({...d, [kind]: d[kind].map((c, k) => k === i ? value : c)}))
    const save = async () => {
        setBusy(true); setError('')
        try { await saveRound(game.id, roundNo, toEntries(game, draft)); navigate(back) } catch (e) {
            setError(messageOf(e, "Could not save the round. Check your connection and try again.")); setBusy(false)
        }
    }
    const clear = async () => {
        setBusy(true); setError('')
        try { await clearRound(game.id, roundNo); navigate(back) } catch (e) {
            setError(messageOf(e, "Could not clear the round. Check your connection and try again.")); setBusy(false); setClearing(false)
        }
    }
    const bad = (kind: Kind) => Boolean(kind === 'calls' ? issues.calls : issues.tricks)
    const cell = (kind: Kind, i: number) => (
        <button className={`eVal ${draft[kind][i] !== original[kind][i] ? 'ch' : ''} ${bad(kind) ? 'bad' : ''}`}
                aria-label={`${kind === 'calls' ? 'Call' : 'Won'} for ${game.players[i].name}: ${shown(draft[kind][i])}`}
                onClick={() => setPicking({kind, seat: i})}>{shown(draft[kind][i])}</button>
    )

    return (
        <main className={'scr hist'}>
            <HistoryBar title={`Round ${roundNo} · ${plural(round.cards, 'card')}`} sub={`${gameDate(game.startedAt)}${dealer ? ` · ${dealer.name} dealt` : ''}`} back={back}/>
            <div className={'scroll'}>
                <div className={'eRow h'}><span/><span>Call</span><span>Won</span><span>Points</span></div>
                {game.players.map((p, i) => {
                    const was = pointsOf(original.calls[i], original.tricks[i]), now = pointsOf(draft.calls[i], draft.tricks[i])
                    return (
                        <div className={'eRow'} key={p.seat}>
                            <span className={'eWho'}><SeatAvatar name={p.name} seat={p.playerId}/><b>{p.name}</b></span>
                            {cell('calls', i)}{cell('tricks', i)}
                            <span className={'ePts'}>{now ?? '–'}{was !== now && <s>was {was ?? '–'}</s>}</span>
                        </div>
                    )
                })}
                <div role={'alert'}>
                    {problems.map(m => <div className={'eMsg bad'} key={m}>{m}</div>)}
                    {!complete && problems.length === 0 && <div className={'eMsg'}>Every player needs a call and the tricks they won.</div>}
                    {change && <div className={'eMsg warn'}><b>This changes the {game.status === 'finished' ? 'winner' : 'leader'}:</b> {change.names.join(' and ')} on {change.total}.</div>}
                    {complete && problems.length === 0 && changed && !change && <div className={'eMsg'}>Follows the rules. Totals will update.</div>}
                    {error && <div className={'eMsg bad'}>{error}</div>}
                </div>
            </div>
            <div className={'foot'}>
                <div className={'duo'}>
                    <button className={'btn sec'} onClick={() => navigate(back)}>Cancel</button>
                    <button className={'btn pri'} onClick={save} disabled={busy || !complete || problems.length > 0 || !changed}>Save round</button>
                </div>
                <button className={'quiet'} onClick={() => setClearing(true)} disabled={busy}>Clear this round</button>
            </div>
            {picking && (
                <NumberSheet title={`${game.players[picking.seat].name} · ${picking.kind === 'calls' ? 'Call' : 'Tricks won'}`} kind={picking.kind}
                             cards={round.cards} value={draft[picking.kind][picking.seat]}
                             onPick={n => { set(picking.kind, picking.seat, n); setPicking(null) }} onClose={() => setPicking(null)}/>
            )}
            {clearing && (
                <BottomSheet title={`Clear round ${roundNo}?`} onClose={() => setClearing(false)} initialFocusRef={keepRef} alert>
                    <h2>Clear round {roundNo}?</h2>
                    <p>Its calls, tricks and points are removed.{game.status === 'finished' && <> The game stops being <b>finished</b> and can be resumed to play this round again.</>}</p>
                    <button ref={keepRef} className={'btn pri'} onClick={() => setClearing(false)}>Keep it</button>
                    <button className={'btn danger'} onClick={clear} disabled={busy}>Clear round</button>
                </BottomSheet>
            )}
        </main>
    )
}
