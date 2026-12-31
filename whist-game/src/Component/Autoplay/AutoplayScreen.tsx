import {ReactNode, useEffect, useRef, useState} from "react";
import {Link} from "react-router-dom";
import {useToast} from "@chakra-ui/react";
import {ONE_TAP_ENTRY, SAVED_POSITION_KEY, SHOW_RECAP} from "./autoplayConfig";
import {
    canAdvance, cardsIn, dealerIn, entryState, lastRound, next, orderOf, Position, previous, rankOf, startPosition,
    stepIndex, stepsOf
} from "./autoplayFlow";
import {NumbersView} from "./NumbersView";
import {DealView, PlayView, RecapView} from "./StepViews";
import {WinnerScreen} from "../EndGameScreen/WinnerScreen";
import {winnerResult} from "../EndGameScreen/winnerResult";
import {useScoresTimeout} from "../EndGameScreen/useScoresTimeout";
import {Icon, plural} from "./parts";
import {useAutoplayGame} from "./useAutoplayGame";
import {useStageGestures} from "./useStageGestures";
import {useWindowWidth} from "./useWindowWidth";
import "./Autoplay.css";

// Where you were, so the table and back lands on the same step. It is only used if the game has got that far.
const SAVED = SAVED_POSITION_KEY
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
    const stage = useRef<HTMLDivElement>(null)
    const firstStep = useRef(true)
    const latest = useRef<{data?: typeof data, pos?: Position, dealerPicked: boolean}>({dealerPicked: false})
    const oneTapTimer = useRef<ReturnType<typeof setTimeout>>()
    const width = useWindowWidth()
    const toast = useToast()

    useEffect(() => {
        if (!data || pos) return
        const start = startPosition(data)
        const saved = readSaved()
        const n = data.playerNames.length
        const usable = saved && saved.round >= 1 && rankOf(saved, n) <= rankOf(start, n)
        setPos(usable ? saved : start)
        // the first dealer is chosen on the setup screen, so a game that has one is not asked again
        setDealerPicked(!!usable || data.calls.length > 0 || dealerIn(data, 1) !== undefined)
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

    // keep looking until the scores of the last round are in, so the winner screen never shows zeros
    const endScoresPending = pos?.kind === 'end' && !!data && winnerResult(data).scoresPending
    const {timedOut: scoresTimedOut, retry: retryScores} = useScoresTimeout(endScoresPending)
    useEffect(() => {
        if (!endScoresPending || scoresTimedOut) return
        const timer = setInterval(reload, 800)
        return () => clearInterval(timer)
    }, [endScoresPending, scoresTimedOut, reload])

    latest.current = {data, pos, dealerPicked}
    useEffect(() => () => clearTimeout(oneTapTimer.current), [])

    const players = data?.playerNames.length ?? 0
    const entry = data && pos && (pos.kind === 'call' || pos.kind === 'trick') ? entryState(data, pos) : undefined
    const ready = !!data && !!pos && !saving && canAdvance(data, pos, dealerPicked)

    const go = (target: Position, how: 'fwd' | 'back') => {
        clearTimeout(oneTapTimer.current)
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
        if (saving || !pos || (pos.kind !== 'call' && pos.kind !== 'trick') || !entry) return
        setPending(value)
        const done = await save(() => pos.kind === 'call'
            ? setCall(pos.round, entry.player, value) : setTrick(pos.round, entry.player, value))
        if (!done || !ONE_TAP_ENTRY) return
        // one-tap entry: a moment later (so the pick is seen), move on if it is still the same step and valid
        oneTapTimer.current = setTimeout(() => {
            const {data: d, pos: p, dealerPicked: picked} = latest.current
            if (d && p && p.round === pos.round && p.kind === pos.kind && p.player === pos.player && canAdvance(d, p, picked)) {
                go(next(p, d), 'fwd')
            }
        }, 380)
    }
    const pickDealer = async (player: number) => {
        setDealerPicked(true)
        if (!(await save(() => setDealer(player)))) setDealerPicked(false)
    }

    const gestures = useStageGestures(goNext, goBack)

    // a new step: move focus to it so a screen reader says what it is (not on the first screen)
    const stepKey = pos ? `${pos.round}-${pos.kind}-${pos.player}` : ''
    useEffect(() => {
        if (!stepKey) return
        if (firstStep.current) firstStep.current = false
        else stage.current?.focus({preventScroll: true})
    }, [stepKey])

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement
            if (target.closest?.('input, select, textarea')) return
            if (e.key === 'ArrowLeft') goBack()
            else if (e.key === 'Enter' && !target.closest?.('button, a')) goNext()
            else if (/^[0-9]$/.test(e.key) && !document.querySelector('.apNum[data-n="10"]')) document.querySelector<HTMLButtonElement>(`.apNum[data-n="${e.key}"]`)?.click()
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

    if (pos.kind === 'end') {
        if (endScoresPending && scoresTimedOut) {
            return (
                <div className="autoplay apCentered">
                    <p>The scores did not come through.</p>
                    <button className="apCta" onClick={() => { retryScores(); reload() }}>Try again</button>
                    <Link className="apCta secondary" to="/game">Open the table view</Link>
                </div>
            )
        }
        if (endScoresPending) return <div className="autoplay apCentered"><p>Adding up the scores…</p></div>
        // the same screen the table ends on; a rematch starts again from the first deal, dealer already chosen
        return <WinnerScreen data={data} onNewPlayers={() => sessionStorage.removeItem(SAVED)}
                             onRematched={async () => {
                                 const start: Position = {round: 1, kind: 'deal', player: 0}
                                 sessionStorage.setItem(SAVED, JSON.stringify(start))
                                 await reload()
                                 setDirection('fade')
                                 setPos(start)
                                 setDealerPicked(true)
                             }}/>
    }

    const steps = stepsOf(players)
    // the rail only takes taps when every segment is at least 44px wide; on a phone the back arrow and swipe do the job
    const railTappable = (Math.min(width, 700) - 36 - 4 * (steps.length + 3)) / steps.length >= 44
    const index = stepIndex(pos, players)
    const dealer = dealerIn(data, pos.round)
    const isLastRound = pos.round >= lastRound(data)
    const name = entry ? data.playerNames[entry.player] : ''

    const stepLabel = (s: Position) => ({
        deal: 'Deal', call: `${data.playerNames[orderOf(data, pos.round)[s.player]]} calls`, play: 'Play the round',
        trick: `${data.playerNames[orderOf(data, pos.round)[s.player]]} tricks`, recap: 'Scores', end: ''
    }[s.kind])

    let cta: {label: ReactNode, disabled?: boolean, onClick: () => void, extra?: JSX.Element}
    switch (pos.kind) {
        case 'deal':
            cta = {label: pos.round === 1 && !dealerPicked ? 'Choose a dealer' : 'Cards dealt, start calls', onClick: goNext}
            break
        case 'call':
        case 'trick': {
            const value = pending ?? entry?.value
            // the number comes first and the name is what gets cut, so a long name never hides what is being confirmed
            cta = {label: value === undefined ? 'Pick a number'
                : <><span className="rest">{pos.kind === 'call' ? 'Call' : 'Won'} {value} for&nbsp;</span><span className="nm">{name}</span></>, onClick: goNext}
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
                <button className="apIcon" aria-label="Back one step" disabled={!previous(pos, data) || saving} onClick={goBack}>
                    <Icon name="back"/>
                </button>
                <div className="apTitle">
                    <b>Round {pos.round} of {lastRound(data) || '?'}</b>
                    <span>{cardsIn(data, pos.round)} {cardsIn(data, pos.round) === 1 ? 'card' : 'cards'} each{dealer ? ` · ${data.playerNames[dealer - 1]} deals` : ''}</span>
                </div>
                <Link className="apIcon" to="/game" aria-label="Open the table view">
                    <Icon name="table"/>
                </Link>
            </div>
            <>
                    <div className={`apRail${railTappable ? '' : ' flat'}`}>
                        {steps.map((s, i) => (
                            <span key={i} style={{display: 'contents'}}>
                                {(i === 1 || i === players + 1 || i === players + 2 || (SHOW_RECAP && i === steps.length - 1)) && <span className="gap"/>}
                                {railTappable
                                    ? <button type="button" aria-label={stepLabel(s)} aria-current={i === index ? 'step' : undefined}
                                              className={i < index ? 'done' : i === index ? 'now' : 'todo'}
                                              disabled={i >= index || saving} onClick={() => go({...s, round: pos.round}, 'back')}/>
                                    : <i aria-hidden="true" className={i < index ? 'done' : i === index ? 'now' : 'todo'}/>}
                            </span>
                        ))}
                    </div>
                    <div className="apRailLabel"><span>{stepLabel(pos)}</span><span>step {index + 1} of {steps.length}</span></div>
            </>
            <div className="apViewWrap">
                <div key={stepKey} ref={stage} tabIndex={-1} role="region" aria-label={`${stepLabel(pos)}, round ${pos.round}`}
                     className={`apView in-${direction}`}>
                    {pos.kind === 'deal' && <DealView data={data} pos={pos} dealerPicked={dealerPicked} onPickDealer={pickDealer}/>}
                    {entry && <NumbersView data={data} pos={pos} entry={entry} shown={pending ?? entry.value} onPick={pick} busy={saving}/>}
                    {pos.kind === 'play' && <PlayView data={data} pos={pos}/>}
                    {pos.kind === 'recap' && <RecapView data={data} pos={pos}/>}
                </div>
            </div>
            <div className="apBottom">
                <button className="apCta" disabled={cta.disabled} onClick={cta.onClick}>
                    <span className="apCtaLabel">{cta.label}</span> <span className="arrow">&rarr;</span>
                </button>
                {cta.extra}
            </div>
        </div>
    )
}
