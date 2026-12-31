import {useToast} from "@chakra-ui/react";
import React, {useCallback, useLayoutEffect, useMemo, useRef, useState} from "react";
import {Link} from "react-router-dom";
import {SkeletonLoader} from "../Loaders/SkeletonLoader";
import {useGameData} from "../../Utils/useGameData";
import {useGameId} from "../../Utils/useGameId";
import {RuleResult} from "../../Utils/gameRules";
import {
    buildRounds, currentRound, Kind, nextSlot, phaseOf, ranks, SheetRound, totals
} from "./gameSheet";
import {NumberPicker} from "./NumberPicker";
import "./GameScreen.css";
import {SettingsMenu} from "../SettingsMenu";

const AVATAR_COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)']
const avatarColor = (player: number) => AVATAR_COLORS[player % AVATAR_COLORS.length]

interface CellRef {
    roundNo: number
    player: number
}

// a correction that can be taken back: the number the cell held before (the server cannot clear a number)
interface Correction extends CellRef {
    kind: Kind
    previous: number
}

const Icon = ({d, extra}: { d: string, extra?: string }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"
         strokeLinejoin="round" aria-hidden="true"><path d={d}/>{extra && <path d={extra}/>}</svg>
)

export const GameScreen = () => {
    const toast = useToast()
    const gameId = useGameId()
    const {
        playerNames, playerCalls, playerTricks, playerScores, dealerAndCards, loading, problem, reload, addCall, addTrick
    } = useGameData(gameId)
    const [editing, setEditing] = useState<CellRef | null>(null)
    const [saving, setSaving] = useState(false)
    // what the save indicator says; after a failed save, `retry` repeats that write
    const [saveFailed, setSaveFailed] = useState(false)
    const retryRef = useRef<(() => Promise<boolean>) | null>(null)
    const [corrections, setCorrections] = useState<Correction[]>([])
    const screenRef = useRef<HTMLDivElement>(null)
    const gridRef = useRef<HTMLDivElement>(null)
    const cellEls = useRef<Record<string, HTMLButtonElement | null>>({})
    const shownRound = useRef<number | null>(null)

    const n = playerNames.length
    const rounds = useMemo(
        () => buildRounds(n, dealerAndCards, playerCalls, playerTricks, playerScores),
        [n, dealerAndCards, playerCalls, playerTricks, playerScores])
    const current = currentRound(rounds)
    const slot = nextSlot(rounds)
    const scores = useMemo(() => totals(rounds, n), [rounds, n])
    const rankOf = ranks(scores)
    const broken = rounds.filter((r) => r.issues.calls || r.issues.tricks)
    const name = (player: number) => playerNames[player]?.username ?? `Player ${player + 1}`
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

    const save = async (
        send: (roundNo: number, player: string, value: number) => Promise<RuleResult>,
        cell: CellRef, value: number
    ): Promise<boolean> => {
        setSaving(true)
        try {
            const verdict = await send(cell.roundNo, `player${cell.player + 1}`, value)
            if (!verdict.ok) toast({
                title: 'That does not follow the rules', description: verdict.message, status: 'error',
                duration: 3000, isClosable: true
            })
            setSaveFailed(false)
            retryRef.current = null
            return verdict.ok
        } catch (error) {
            console.error(error)
            setSaveFailed(true)
            return false
        } finally {
            setSaving(false)
        }
    }

    const pick = async (kind: Kind, value: number) => {
        if (!editing) return
        const cell = editing
        const previous = rounds[cell.roundNo - 1]?.cells[cell.player][kind]
        if (previous === value) return closePicker()
        closePicker()
        if (navigator.vibrate) navigator.vibrate(8)
        const attempt = async () => {
            const saved = await save(kind === 'call' ? addCall : addTrick, cell, value)
            if (saved && typeof previous === 'number') setCorrections((list) => [...list, {...cell, kind, previous}])
            return saved
        }
        retryRef.current = attempt
        await attempt()
    }

    const undo = async () => {
        const last = corrections[corrections.length - 1]
        if (!last || saving || saveFailed) return
        closePicker()
        const attempt = async () => {
            const saved = await save(last.kind === 'call' ? addCall : addTrick, last, last.previous)
            if (saved) setCorrections((list) => list.slice(0, -1))
            return saved
        }
        retryRef.current = attempt
        await attempt()
    }

    const retry = () => { if (!saving) retryRef.current?.() }

    const openCell = (round: SheetRound, player: number) => {
        // a failed save stays on screen with its Retry until it goes through, so no other cell is opened meanwhile
        if (saving || saveFailed || round.roundNo > lastCalledRound + 1) return
        setEditing({roundNo: round.roundNo, player})
    }

    const title = rounds.length === 0
        ? {main: loading ? 'Loading…' : 'Whist', sub: ''}
        : !current
        ? {main: 'Game over', sub: `${rounds.length} rounds played`}
        : {
            main: `Round ${current.roundNo} · ${current.cards} card${current.cards === 1 ? '' : 's'}`,
            sub: current.dealer === null
                ? 'No dealer set · start a new game' // the first dealer is chosen on the setup screen
                : <>{name(current.dealer)} deals · <em>{phaseOf(current) === 'call' ? 'calls' : 'tricks'}: {slot ? name(slot.player) : ''} next</em></>
        }
    const editingRound = editing ? rounds[editing.roundNo - 1] : undefined
    const firstBroken = broken[0]

    if (problem) {
        return (
            <div className='gsScreen'>
                <div className='gsBar'>
                    <Link to='/' className='gsIb' aria-label='go home'><Icon d='M15 5l-7 7 7 7'/></Link>
                    <div className='gsTitle'><b>Whist</b></div>
                    <SettingsMenu/>
                </div>
                <div className='gsWarn' role='alert' style={{margin: '12px 8px'}}>
                    {problem === 'missing' ? 'That game was not found.' : 'Could not reach the server.'}
                    {problem === 'unreachable' && <> <button className='gsRetry' onClick={reload}>Try again</button></>}
                </div>
            </div>
        )
    }

    return (
        <div className='gsScreen' ref={screenRef} style={{'--n': n} as React.CSSProperties}>
            <div className='gsBar'>
                <Link to='/setup' className='gsIb' aria-label='go back'><Icon d='M15 5l-7 7 7 7'/></Link>
                <div className='gsTitle'><b>{title.main}</b><span>{title.sub}</span></div>
                <Link to={`/autoplay/${gameId}`} className='gsIb' aria-label='autoplay'><Icon d='M7 4l13 8-13 8z'/></Link>
                <button className='gsIb' aria-label='undo last correction' title='Undo the last correction'
                        disabled={corrections.length === 0 || saving || saveFailed} onClick={undo}>
                    <Icon d='M9 14 4 9l5-5' extra='M4 9h10.5a5.5 5.5 0 0 1 0 11H11'/>
                </button>
                <Link to={`/endGame/${gameId}`} className='gsIb' aria-label='end game'><Icon d='M5 21V4h11l-1.5 4L16 12H5'/></Link>
                <SettingsMenu/>
            </div>
            <div className={`gsSave${saveFailed ? ' bad' : ''}`} role='status'>
                {saveFailed
                    ? <>Could not save that. <button className='gsRetry' onClick={retry} disabled={saving}>Retry</button></>
                    : saving ? 'Saving…' : 'Saved'}
            </div>
            <SkeletonLoader isLoaded={!loading}>
                <div className='gsHead'>
                    <span className='gsKey'><i>call</i><i>won</i></span>
                    {playerNames.map((user, p) => (
                        <div className='gsPl' key={user.id ?? p}>
                            <span className='gsAv' style={{background: avatarColor(p)}}>{user.username.charAt(0).toUpperCase()}</span>
                            <span title={user.username}>{user.username}</span>
                        </div>
                    ))}
                </div>
                {firstBroken && (
                    <div className='gsWarn' role='alert'>
                        Round {firstBroken.roundNo}: {[firstBroken.issues.calls, firstBroken.issues.tricks].filter(Boolean).join(' ')}
                        {broken.length > 1 && ` ${broken.length - 1} more round${broken.length > 2 ? 's' : ''} break a rule.`}
                    </div>
                )}
                <div className='gsGrid' ref={gridRef} onScroll={closePicker}>
                    {rounds.map((round) => (
                        <div key={round.roundNo}
                             className={`gsRow ${round.roundNo === current?.roundNo ? 'cur' : ''} ${round.issues.calls || round.issues.tricks ? 'bad' : ''}`}>
                            <div className='gsRn'>{round.cards}<small>R{round.roundNo}</small></div>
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
                                const state = cell.points !== null ? `called ${cell.call}, won ${cell.won}, ${cell.points} points`
                                    : cell.call !== null ? `called ${cell.call}` : 'empty'
                                return (
                                    <button key={p} data-cell ref={(el) => { cellEls.current[`${round.roundNo}-${p}`] = el }}
                                            className={`gsCell ${cls} ${isNext ? 'next' : ''} ${round.dealer === p ? 'dl' : ''} ${editing?.roundNo === round.roundNo && editing.player === p ? 'editing' : ''}`}
                                            aria-label={`${name(p)}, round ${round.roundNo}, ${state}${round.dealer === p ? ', dealer' : ''}`}
                                            onClick={() => openCell(round, p)}>{inner}</button>
                                )
                            })}
                        </div>
                    ))}
                </div>
                <div className='gsFoot'>
                    <span className='gsRn'><small>Total</small></span>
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
            </SkeletonLoader>
        </div>
    )
}
