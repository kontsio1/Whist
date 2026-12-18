import {useEffect, useRef, useState} from "react";
import {Link} from "react-router-dom";
import {useToast} from "@chakra-ui/react";
import {ONE_TAP_ENTRY, SHOW_RECAP} from "./autoplayConfig";
import {
    canAdvance, cardsIn, dealerIn, entryState, lastRound, next, orderOf, Position, previous, rankOf, startPosition,
    stepIndex, stepsOf
} from "./autoplayFlow";
import {NumbersView} from "./NumbersView";
import {DealView, EndActions, EndView, PlayView, RecapView} from "./StepViews";
import {Icon, plural} from "./parts";
import {useAutoplayGame} from "./useAutoplayGame";
import {useStageGestures} from "./useStageGestures";
import "./Autoplay.css";

// Where you were, so the table and back lands on the same step. It is only used if the game has got that far.
const SAVED = 'whist.autoplay.position'
const readSaved = (): Position | undefined => {
    try {
        return JSON.parse(sessionStorage.getItem(SAVED) ?? 'null') ?? undefined
    } catch {
        return undefined
    }
}

export const AutoplayScreen = () => {
    const {data, error, reload, setDealer, setCall, setTrick} = useAutoplayGame()
    const [pos, setPos] = useState<Position>()
    const [direction, setDirection] = useState<'fwd' | 'back' | 'fade'>('fade')
    const [saving, setSaving] = useState(false)
    const [pending, setPending] = useState<number>()
    const [dealerPicked, setDealerPicked] = useState(false)
    const autoAdvance = useRef(false)
    const toast = useToast()

    useEffect(() => {
        if (!data || pos) return
        const start = startPosition(data)
        const saved = readSaved()
        const n = data.playerNames.length
        const usable = saved && saved.round >= 1 && rankOf(saved, n) <= rankOf(start, n)
        setPos(usable ? saved : start)
        setDealerPicked(!!usable || data.calls.length > 0)
    }, [data, pos])

    useEffect(() => {
        if (pos) sessionStorage.setItem(SAVED, JSON.stringify(pos))
    }, [pos])

    // the server works out the scores a moment after the last trick: look again once it has
    const waitsForScores = pos?.kind === 'recap' || pos?.kind === 'end'
    useEffect(() => {
        if (!waitsForScores) return
        reload()
        const timer = setTimeout(reload, 1000)
        return () => clearTimeout(timer)
    }, [waitsForScores, reload])

    const players = data?.playerNames.length ?? 0
    const entry = data && pos && (pos.kind === 'call' || pos.kind === 'trick') ? entryState(data, pos) : undefined
    const ready = !!data && !!pos && !saving && canAdvance(data, pos, dealerPicked)

    const go = (target: Position, how: 'fwd' | 'back') => {
        setDirection(how)
        setPending(undefined)
        setPos(target)
    }
    const goNext = () => {
        if (data && pos && ready) go(next(pos, data), 'fwd')
    }
    const goBack = () => {
        const before = data && pos && previous(pos, data)
        if (before && !saving) go(before, 'back')
    }
    const finishNow = () => pos && go({round: pos.round, kind: 'end', player: 0}, 'fwd')

    const save = async (write: () => Promise<void>) => {
        setSaving(true)
        try {
            await write()
            return true
        } catch (e) {
            console.error(e)
            toast({title: 'Could not save', description: 'Check the connection and try again.', status: 'error', duration: 3000, isClosable: true})
            return false
        } finally {
            setPending(undefined)
            setSaving(false)
        }
    }
    const pick = async (value: number) => {
        if (!pos || (pos.kind !== 'call' && pos.kind !== 'trick') || !entry) return
        setPending(value)
        const done = await save(() => pos.kind === 'call'
            ? setCall(pos.round, entry.player, value) : setTrick(pos.round, entry.player, value))
        autoAdvance.current = done && ONE_TAP_ENTRY
    }
    const pickDealer = async (player: number) => {
        setDealerPicked(true)
        if (!(await save(() => setDealer(player)))) setDealerPicked(false)
    }

    // one-tap entry: once the server has the number, move on (a moment later, so the pick is seen)
    useEffect(() => {
        if (!autoAdvance.current || !data || !pos || saving || !canAdvance(data, pos, dealerPicked)) return
        autoAdvance.current = false
        const timer = setTimeout(() => go(next(pos, data), 'fwd'), 380)
        return () => clearTimeout(timer)
    })

    const gestures = useStageGestures(goNext, goBack)

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement
            if (target.closest?.('input, select, textarea')) return
            if (e.key === 'ArrowLeft') goBack()
            else if (e.key === 'Enter' && !target.closest?.('button, a')) goNext()
            else if (/^[0-9]$/.test(e.key)) document.querySelector<HTMLButtonElement>(`.apNum[data-n="${e.key}"]`)?.click()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    })

    if (error && !data) {
        return (
            <div className="autoplay apCentered">
                <p>Could not reach the game.</p>
                <button className="apCta" onClick={reload}>Try again</button>
                <Link className="apCta secondary" to="/game">Back to the table</Link>
            </div>
        )
    }
    if (!data || !pos) {
        return <div className="autoplay apCentered"><p>Loading…</p></div>
    }
    if (players === 0) {
        return (
            <div className="autoplay apCentered">
                <p>There is no game yet.</p>
                <Link className="apCta" to="/setup">Set up a game</Link>
            </div>
        )
    }

    const steps = stepsOf(players)
    const index = stepIndex(pos, players)
    const cards = cardsIn(data, pos.round)
    const dealer = dealerIn(data, pos.round)
    const isEnd = pos.kind === 'end'
    const isLastRound = pos.round >= lastRound(data)
    const name = entry ? data.playerNames[entry.player] : ''

    const stepLabel = (s: Position) => ({
        deal: 'Deal', call: `${data.playerNames[orderOf(data, pos.round)[s.player]]} calls`, play: 'Play the round',
        trick: `${data.playerNames[orderOf(data, pos.round)[s.player]]} tricks`, recap: 'Scores', end: ''
    }[s.kind])

    let cta: {label: string, disabled?: boolean, onClick: () => void, extra?: JSX.Element}
    switch (pos.kind) {
        case 'deal':
            cta = {label: pos.round === 1 && !dealerPicked ? 'Choose a dealer' : 'Cards dealt, start calls', onClick: goNext}
            break
        case 'call':
        case 'trick': {
            const verb = pos.kind === 'call' ? 'calls' : 'won'
            const value = pending ?? entry?.value
            cta = {label: value === undefined ? 'Pick a number' : `${name} ${verb} ${value}`, onClick: goNext}
            break
        }
        case 'play':
            cta = {label: 'Round finished, enter tricks', onClick: goNext}
            break
        default:
            cta = {
                label: isLastRound ? 'Finish the game' : `Next round (${plural(cardsIn(data, pos.round + 1), 'card')})`,
                onClick: goNext,
                extra: isLastRound ? undefined : <button className="apCta secondary" onClick={finishNow}>End the game here</button>
            }
    }
    cta.disabled = !ready

    return (
        <div className="autoplay" {...gestures}>
            <div className="apTop">
                <button className="apIcon" aria-label="Back one step" disabled={isEnd || !previous(pos, data) || saving} onClick={goBack}>
                    <Icon name="back"/>
                </button>
                <div className="apTitle">
                    {isEnd ? <><b>Game over</b><span>{plural(lastRound(data), 'round')} in the game</span></>
                        : <><b>Round {pos.round} of {lastRound(data) || '?'}</b>
                            <span>{cardsIn(data, pos.round)} {cardsIn(data, pos.round) === 1 ? 'card' : 'cards'} each{dealer ? ` · ${data.playerNames[dealer - 1]} deals` : ''}</span></>}
                </div>
                <Link className="apIcon" to="/game" aria-label="Open the table view" style={isEnd ? {visibility: 'hidden'} : undefined}>
                    <Icon name="table"/>
                </Link>
            </div>
            {!isEnd && (
                <>
                    <div className="apRail">
                        {steps.map((s, i) => (
                            <span key={i} style={{display: 'contents'}}>
                                {(i === 1 || i === players + 1 || i === players + 2 || (SHOW_RECAP && i === steps.length - 1)) && <span className="gap"/>}
                                <button type="button" aria-label={stepLabel(s)} aria-current={i === index ? 'step' : undefined}
                                        className={i < index ? 'done' : i === index ? 'now' : 'todo'}
                                        disabled={i >= index || saving} onClick={() => go({...s, round: pos.round}, 'back')}/>
                            </span>
                        ))}
                    </div>
                    <div className="apRailLabel"><span>{stepLabel(pos)}</span><span>step {index + 1} of {steps.length}</span></div>
                </>
            )}
            <div className="apViewWrap">
                <div key={`${pos.round}-${pos.kind}-${pos.player}`} className={`apView in-${direction}`}>
                    {pos.kind === 'deal' && <DealView data={data} pos={pos} dealerPicked={dealerPicked} onPickDealer={pickDealer}/>}
                    {entry && <NumbersView data={data} pos={pos} entry={entry} shown={pending ?? entry.value} onPick={pick}/>}
                    {pos.kind === 'play' && <PlayView data={data} pos={pos}/>}
                    {pos.kind === 'recap' && <RecapView data={data} pos={pos}/>}
                    {isEnd && <EndView data={data}/>}
                </div>
            </div>
            <div className="apBottom">
                {isEnd ? <EndActions onPlayAgain={() => sessionStorage.removeItem(SAVED)}/> : (
                    <>
                        <button className="apCta" disabled={cta.disabled} onClick={cta.onClick}>
                            {cta.label} <span className="arrow">&rarr;</span>
                        </button>
                        {cta.extra}
                    </>
                )}
            </div>
        </div>
    )
}
