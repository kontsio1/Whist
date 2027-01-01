import {useToast} from "@chakra-ui/react";
import React, {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from "react";
import {Link, useNavigate} from "react-router-dom";
import {Loading, useMinLoop} from "../Loaders/Loading";
import {useT} from "../../i18n";
import {showError} from "../../Utils/errorToast";
import {useGameData} from "../../Utils/useGameData";
import {useGameId} from "../../Utils/useGameId";
import {RuleResult} from "../../Utils/gameRules";
import {
    buildRounds, currentRound, Kind, nextSlot, ranks, SheetRound, totals
} from "./gameSheet";
import {NumberPicker} from "./NumberPicker";
import {AchievementLayer} from "../Achievements/AchievementLayer";
import {remember, useGameMedals} from "../Achievements/useAchievements";
import "./GameScreen.css";

const AVATAR_COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)']
const avatarColor = (player: number) => AVATAR_COLORS[player % AVATAR_COLORS.length]

interface CellRef {
    roundNo: number
    player: number
}

// a correction that can be taken back: the number the cell held before (the server cannot clear a number)
interface Correction extends CellRef {
    id: number // the pick that made it (see useGameData)
    kind: Kind
    previous: number
}

const Icon = ({d, extra}: { d: string, extra?: string }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"
         strokeLinejoin="round" aria-hidden="true"><path d={d}/>{extra && <path d={extra}/>}</svg>
)

export const GameScreen = () => {
    const toast = useToast()
    const navigate = useNavigate()
    const {t} = useT()
    const gameId = useGameId()
    const {
        rows: gameRows, playerNames, playerCalls, playerTricks, playerScores, dealerAndCards, loading, problem, reload, addCall, addTrick,
        saveFailed, failedPick, retry: retrySave, flush, pending
    } = useGameData(gameId)
    const [editing, setEditing] = useState<CellRef | null>(null)
    const medals = useGameMedals(gameRows)
    // only the screen's own first load shows the animation (held for its whole loop); a pick never does
    const holdLoad = useMinLoop(loading)
    const [corrections, setCorrections] = useState<Correction[]>([])
    // what the polite live region says: the cell that was just changed, once
    const [announce, setAnnounce] = useState('')
    const screenRef = useRef<HTMLDivElement>(null)
    const gridRef = useRef<HTMLDivElement>(null)
    const cellEls = useRef<Record<string, HTMLButtonElement | null>>({})
    const shownRound = useRef<number | null>(null)
    // the correction of the pick that failed, so that Retry can put it back
    const failedCorrection = useRef<Correction | null>(null)

    const n = playerNames.length
    const rounds = useMemo(
        () => buildRounds(n, dealerAndCards, playerCalls, playerTricks, playerScores),
        [n, dealerAndCards, playerCalls, playerTricks, playerScores])
    const current = currentRound(rounds)
    const slot = nextSlot(rounds)
    const scores = useMemo(() => totals(rounds, n), [rounds, n])
    const rankOf = ranks(scores)
    const broken = rounds.filter((r) => r.issues.calls || r.issues.tricks)
    const name = (player: number) => playerNames[player]?.username ?? t('game.playerN', {n: player + 1})
    // the server takes a round's first call only once the round before it has one
    const lastCalledRound = playerCalls?.length ?? 0
    const lastTrickedRound = playerTricks?.length ?? 0

    // open on the current round, and centre on it again when the round changes
    useLayoutEffect(() => {
        const grid = gridRef.current
        const key = current?.roundNo ?? rounds.length
        if (loading || !grid || shownRound.current === key || rounds.length === 0) return
        shownRound.current = key
        const row = grid.children[Math.min(key, rounds.length) - 1] as HTMLElement | undefined
        if (row) grid.scrollTop = row.offsetTop - grid.clientHeight * 0.6
    })

    const closePicker = useCallback(() => setEditing(null), [])

    // a failed save takes the corrections of that pick and of every pick after it with it: those values were never saved
    useEffect(() => {
        if (!failedPick) return
        closePicker()
        failedCorrection.current = corrections.find((c) => c.id === failedPick.id) ?? null
        setCorrections((list) => list.filter((c) => c.id < failedPick.id))
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [failedPick])

    const showRefusal = (verdict: RuleResult) => showError(toast, t('game.toastTitle'), verdict.message ?? '')

    // the changed cell is read out once, from its own label once the table has it (the focus does not move)
    const [changed, setChanged] = useState<{ key: string, n: number } | null>(null)
    useEffect(() => {
        if (changed) setAnnounce(cellEls.current[changed.key]?.getAttribute('aria-label') ?? '')
    }, [changed])
    const say = (cell: CellRef) => setChanged((c) => ({key: `${cell.roundNo}-${cell.player}`, n: (c?.n ?? 0) + 1}))

    const pick = (kind: Kind, value: number) => {
        if (!editing) return
        if (saveFailed) return closePicker() // the failed change waits for its Retry
        const cell = editing
        const previous = rounds[cell.roundNo - 1]?.cells[cell.player][kind]
        closePicker()
        if (previous === value) return
        if (navigator.vibrate) navigator.vibrate(8)
        // the table shows the number at once; the save goes on in the background (see useGameData)
        const verdict = (kind === 'call' ? addCall : addTrick)(cell.roundNo, `player${cell.player + 1}`, value)
        if (!verdict.ok) return showRefusal(verdict)
        say(cell)
        if (typeof previous === 'number') setCorrections((list) => [...list, {...cell, kind, previous, id: verdict.id ?? 0}])
    }

    const undo = () => {
        const last = corrections[corrections.length - 1]
        if (!last || saveFailed) return
        closePicker()
        // undo is a pick like any other: it queues the number the cell held before
        const verdict = (last.kind === 'call' ? addCall : addTrick)(last.roundNo, `player${last.player + 1}`, last.previous)
        if (!verdict.ok) return showRefusal(verdict)
        say(last)
        setCorrections((list) => list.slice(0, -1))
    }

    // repeats the save that failed and nothing else
    const retry = () => {
        const verdict = retrySave()
        if (!verdict.ok) return showRefusal(verdict)
        const was = failedCorrection.current
        failedCorrection.current = null
        if (was) setCorrections((list) => [...list, {...was, id: verdict.id ?? 0}])
    }

    // Leaving with saves pending: the links wait for the queue to finish and go on once it has; if a save fails the player
    // stays here, where the warning and Retry are. Closing the tab asks first, and a failure after the screen has gone is toasted.
    const leave = (to: string) => (event: React.MouseEvent) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || !pending()) return
        event.preventDefault()
        flush().then((ok) => { if (ok) navigate(to) })
    }
    const lostWarning = useRef(() => {})
    lostWarning.current = () => showError(toast, t('game.toastTitle'), t('game.saveLost'))
    useEffect(() => {
        const ask = (event: BeforeUnloadEvent) => { if (pending()) { event.preventDefault(); event.returnValue = '' } }
        window.addEventListener('beforeunload', ask)
        return () => {
            window.removeEventListener('beforeunload', ask)
            if (pending()) flush().then((ok) => { if (!ok) lostWarning.current() })
        }
    }, [pending, flush])

    const openCell = (round: SheetRound, player: number) => {
        // a failed save stays on screen with its Retry until it goes through, so no other cell is opened meanwhile
        if (saveFailed || round.roundNo > lastCalledRound + 1) return
        setEditing({roundNo: round.roundNo, player})
    }

    const title = rounds.length === 0
        ? {main: loading ? t('common.loading') : t('app.title'), sub: ''}
        : !current
        ? {main: t('game.over'), sub: t('game.roundsPlayed', {count: rounds.length})}
        : {
            main: t('game.round', {round: current.roundNo}),
            sub: current.dealer === null ? t('game.noDealer') : '' // the first dealer is chosen on the setup screen
        }
    // the first two characters (whole characters, so Greek and accents survive) of the round's dealer, under the cards
    const dealerTag = (round: SheetRound) => round.dealer === null ? '' : Array.from(playerNames[round.dealer]?.username ?? '').slice(0, 2).join('')
    const editingRound = editing ? rounds[editing.roundNo - 1] : undefined
    const firstBroken = broken[0]

    if (problem) {
        return (
            <div className='gsScreen'>
                <div className='gsBar'>
                    <Link to='/' className='gsIb' aria-label={t('game.goHome')}><Icon d='M15 5l-7 7 7 7'/></Link>
                    <div className='gsTitle'><b>{t('app.title')}</b></div>
                </div>
                <div className='gsWarn' role='alert' style={{margin: '12px 8px'}}>
                    {problem === 'missing' ? t('err.gameNotFound') : t('game.unreachable')}
                    {problem === 'unreachable' && <> <button className='gsRetry' onClick={reload}>{t('common.tryAgain')}</button></>}
                </div>
            </div>
        )
    }

    return (
        <div className='gsScreen' ref={screenRef} style={{'--n': n} as React.CSSProperties}>
            <div className='gsBar'>
                <Link to='/' className='gsIb' aria-label={t('game.menu')} onClick={leave('/')}><Icon d='M4 7h16M4 12h16M4 17h16'/></Link>
                <div className='gsTitle'><b>{title.main}</b><span>{title.sub}</span></div>
                <Link to={`/autoplay/${gameId}`} className='gsIb' aria-label={t('game.autoplay')} onClick={leave(`/autoplay/${gameId}`)}><Icon d='M7 4l13 8-13 8z'/></Link>
                <button className='gsIb' aria-label={t('game.undo')} title={t('game.undoTitle')}
                        disabled={corrections.length === 0 || saveFailed} onClick={undo}>
                    <Icon d='M9 14 4 9l5-5' extra='M4 9h10.5a5.5 5.5 0 0 1 0 11H11'/>
                </button>
                <Link to={`/endGame/${gameId}`} className='gsIb' aria-label={t('game.endGame')} onClick={leave(`/endGame/${gameId}`)}><Icon d='M5 21V4h11l-1.5 4L16 12H5'/></Link>
            </div>
            {saveFailed && (
                <div className='gsSave' role='alert'>
                    {t('game.saveFailed')} <button className='gsRetry' onClick={retry}>{t('game.retry')}</button>
                </div>
            )}
            {loading || holdLoad ? <Loading/> : <>
                <div className='gsHead'>
                    <span className='gsKey'><i>{t('game.keyCall')}</i><i>{t('game.keyWon')}</i></span>
                    {playerNames.map((user, p) => (
                        <div className='gsPl' key={user.id ?? p}>
                            <span className='gsAv' style={{background: avatarColor(p)}}>{user.username.charAt(0).toUpperCase()}</span>
                            <span title={user.username}>{user.username}</span>
                        </div>
                    ))}
                </div>
                {firstBroken && (
                    <div className='gsWarn' role='alert'>
                        {t('game.brokenRound', {round: firstBroken.roundNo, issues: [firstBroken.issues.calls, firstBroken.issues.tricks].filter(Boolean).join(' ')})}
                        {broken.length > 1 && ` ${t('game.moreBroken', {count: broken.length - 1})}`}
                    </div>
                )}
                <div className='gsGrid' ref={gridRef} onScroll={closePicker}>
                    {rounds.map((round) => (
                        <div key={round.roundNo}
                             className={`gsRow ${round.roundNo === current?.roundNo ? 'cur' : ''} ${round.issues.calls || round.issues.tricks ? 'bad' : ''}`}>
                            <div className='gsRn'>{round.cards}{dealerTag(round) && <small>{dealerTag(round)}</small>}</div>
                            {round.cells.map((cell, p) => {
                                const isCurrent = round.roundNo === current?.roundNo
                                const isNext = slot?.roundNo === round.roundNo && slot.player === p
                                let cls: string, inner: React.ReactNode = null
                                if (cell.points !== null) {
                                    cls = cell.call === cell.won ? 'hit' : 'miss'
                                    inner = <><b>{cell.points}</b><span className='gsPair'>{cell.call}/{cell.won}</span></>
                                } else if (cell.call !== null) {
                                    cls = 'called'
                                    inner = <span className='gsSolo'>{cell.call}</span>
                                } else cls = isCurrent ? 'wait' : 'later'
                                const state = cell.points !== null ? t('game.cellScored', {call: cell.call ?? '', won: cell.won ?? '', points: cell.points})
                                    : cell.call !== null ? t('game.cellCalled', {call: cell.call}) : t('game.cellEmpty')
                                return (
                                    <button key={p} data-cell ref={(el) => { cellEls.current[`${round.roundNo}-${p}`] = el }}
                                            className={`gsCell ${cls} ${isNext ? 'next' : ''} ${round.dealer === p ? 'dl' : ''} ${editing?.roundNo === round.roundNo && editing.player === p ? 'editing' : ''}`}
                                            aria-label={t('game.cellAria', {name: name(p), round: round.roundNo, state}) + (round.dealer === p ? t('game.cellDealer') : '')}
                                            onClick={() => openCell(round, p)}>{inner}</button>
                                )
                            })}
                        </div>
                    ))}
                </div>
                <div className='gsFoot'>
                    <span className='gsRn'><small>{t('game.total')}</small></span>
                    {scores.map((score, p) => (
                        <div key={p} className={`gsTot ${rankOf[p] === 1 && score ? 'first' : ''}`}>
                            {score}<small>#{rankOf[p]}</small>
                        </div>
                    ))}
                </div>
                {editing && editingRound && (
                    <NumberPicker round={editingRound} player={editing.player} playerName={name(editing.player)}
                                  avatarColor={avatarColor(editing.player)}
                                  wonAllowed={editing.roundNo <= lastTrickedRound + 1}
                                  anchor={cellEls.current[`${editing.roundNo}-${editing.player}`]}
                                  container={screenRef.current} onPick={pick} onClose={closePicker}/>
                )}
            </>}
            <div className='gsSr' role='status' aria-live='polite'>{announce}</div>
            <AchievementLayer events={medals} paused={editing !== null} onShown={(e) => remember(e.gameId, [e.key])}/>
        </div>
    )
}
