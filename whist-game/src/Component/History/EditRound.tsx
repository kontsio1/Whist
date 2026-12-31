import React, {useCallback, useEffect, useRef, useState} from "react";
import {Link, useNavigate, useParams} from "react-router-dom";
import {clearRound, GameDetail, getGame, messageOf, saveRound} from "../../Utils/gamesApi";
import {problemOf} from "../../Utils/useGameId";
import {Cell} from "../../Utils/gameRules";
import {SeatAvatar} from "../screenParts";
import {BottomSheet} from "./BottomSheet";
import {HistoryBar, LoadState} from "./parts";
import {useMinLoop} from "../Loaders/Loading";
import {displayName, joinList, rich, t, useT} from "../../i18n";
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
                        aria-label={t('picker.number', {kind: kind === 'calls' ? t('picker.call') : t('picker.won'), value: n})} onClick={() => onPick(n)}>{n}</button>
            ))}
        </div>
    </BottomSheet>
)

/** Edit one round of any game (a finished one too): its calls and tricks, under the rules of live play. Nothing is
 *  saved until Save round; the server checks the same rules and saves the whole round or nothing. */
export const EditRound = () => {
    useT()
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

    const hold = useMinLoop(game === 'loading')
    const back = `/history/${gameId}`
    if (game === 'missing') {
        return (
            <main className={'scr hist'}><HistoryBar title={t('edit.title')} back={'/players'}/>
                <div className={'hEmpty'}><b>{t('edit.noRound')}</b>{t('edit.noRoundText')}
                    <Link className={'btn pri'} to={'/players'}><span>{t('nav.players')}</span></Link></div></main>
        )
    }
    if (hold || typeof game === 'string' || draft === null || roundNo === null) {
        return <main className={'scr hist'}><HistoryBar title={t('edit.title')} back={back}/><LoadState state={!hold && game === 'error' ? 'error' : 'loading'} retry={load} what={'round'}/></main>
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
            setError(messageOf(e, t('edit.saveFailed'))); setBusy(false)
        }
    }
    const clear = async () => {
        setBusy(true); setError('')
        try { await clearRound(game.id, roundNo); navigate(back) } catch (e) {
            setError(messageOf(e, t('edit.clearFailed'))); setBusy(false); setClearing(false)
        }
    }
    const bad = (kind: Kind) => Boolean(kind === 'calls' ? issues.calls : issues.tricks)
    const cell = (kind: Kind, i: number) => (
        <button className={`eVal ${draft[kind][i] !== original[kind][i] ? 'ch' : ''} ${bad(kind) ? 'bad' : ''}`}
                aria-label={t(kind === 'calls' ? 'edit.callFor' : 'edit.wonFor', {name: displayName(game.players[i].name), value: shown(draft[kind][i])})}
                onClick={() => setPicking({kind, seat: i})}>{shown(draft[kind][i])}</button>
    )

    return (
        <main className={'scr hist'}>
            <HistoryBar title={t('game.roundTitle', {round: roundNo, cards: plural(round.cards, 'card')})} sub={`${gameDate(game.startedAt)}${dealer ? t('edit.dealt', {name: displayName(dealer.name)}) : ''}`} back={back}/>
            <div className={'scroll'}>
                <div className={'eRow h'}><span/><span>{t('picker.call')}</span><span>{t('picker.won')}</span><span>{t('edit.points')}</span></div>
                {game.players.map((p, i) => {
                    const was = pointsOf(original.calls[i], original.tricks[i]), now = pointsOf(draft.calls[i], draft.tricks[i])
                    return (
                        <div className={'eRow'} key={p.seat}>
                            <span className={'eWho'}><SeatAvatar name={displayName(p.name)} seat={p.playerId}/><b>{displayName(p.name)}</b></span>
                            {cell('calls', i)}{cell('tricks', i)}
                            <span className={'ePts'}>{now ?? '–'}{was !== now && <s>{t('edit.was', {n: was ?? '–'})}</s>}</span>
                        </div>
                    )
                })}
                <div role={'alert'}>
                    {problems.map(m => <div className={'eMsg bad'} key={m}>{m}</div>)}
                    {!complete && problems.length === 0 && <div className={'eMsg'}>{t('edit.needAll')}</div>}
                    {change && <div className={'eMsg warn'}>{rich(t(game.status === 'finished' ? 'edit.changesWinner' : 'edit.changesLeader', {names: joinList(change.names.map(displayName)), total: change.total}))}</div>}
                    {complete && problems.length === 0 && changed && !change && <div className={'eMsg'}>{t('edit.follows')}</div>}
                    {error && <div className={'eMsg bad'}>{error}</div>}
                </div>
            </div>
            <div className={'foot'}>
                <div className={'duo'}>
                    <button className={'btn sec'} onClick={() => navigate(back)}>{t('common.cancel')}</button>
                    <button className={'btn pri'} onClick={save} disabled={busy || !complete || problems.length > 0 || !changed}>{t('edit.save')}</button>
                </div>
                <button className={'quiet'} onClick={() => setClearing(true)} disabled={busy}>{t('edit.clear')}</button>
            </div>
            {picking && (
                <NumberSheet title={t(picking.kind === 'calls' ? 'edit.numTitleCall' : 'edit.numTitleWon', {name: displayName(game.players[picking.seat].name)})} kind={picking.kind}
                             cards={round.cards} value={draft[picking.kind][picking.seat]}
                             onPick={n => { set(picking.kind, picking.seat, n); setPicking(null) }} onClose={() => setPicking(null)}/>
            )}
            {clearing && (
                <BottomSheet title={t('edit.clearTitle', {round: roundNo})} onClose={() => setClearing(false)} initialFocusRef={keepRef} alert>
                    <h2>{t('edit.clearTitle', {round: roundNo})}</h2>
                    <p>{t('edit.clearBody')}{game.status === 'finished' && rich(t('edit.clearFinished'))}</p>
                    <button ref={keepRef} className={'btn pri'} onClick={() => setClearing(false)}>{t('edit.keepIt')}</button>
                    <button className={'btn danger'} onClick={clear} disabled={busy}>{t('edit.clearBtn')}</button>
                </BottomSheet>
            )}
        </main>
    )
}
