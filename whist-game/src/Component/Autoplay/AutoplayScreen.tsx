import {ReactNode, useEffect, useRef, useState} from "react";
import {Link, useNavigate} from "react-router-dom";
import {useT} from "../../i18n";
import {showError} from "../../Utils/errorToast";
import {useGameId} from "../../Utils/useGameId";
import {useToast} from "@chakra-ui/react";
import {ONE_TAP_ENTRY, savedPositionKey, SHOW_RECAP} from "./autoplayConfig";
import {
    canAdvance, cardsIn, dealerIn, entryState, lastRound, next, orderOf, Position, previous, rankOf, startPosition,
    stepIndex, stepsOf
} from "./autoplayFlow";
import {NumbersView} from "./NumbersView";
import {Loading} from "../Loaders/Loading";
import {DealView, PlayView, RecapView} from "./StepViews";
import {WinnerScreen} from "../EndGameScreen/WinnerScreen";
import {winnerResult} from "../EndGameScreen/winnerResult";
import {useScoresTimeout} from "../EndGameScreen/useScoresTimeout";
import {Icon} from "./parts";
import {useAutoplayGame} from "./useAutoplayGame";
import {useStageGestures} from "./useStageGestures";
import {useWindowWidth} from "./useWindowWidth";
import "./Autoplay.css";
import {SettingsMenu} from "../SettingsMenu";

// Where you were, so the table and back lands on the same step. It is only used if the game has got that far.
const readSaved = (key: string): Position | undefined => {
    try {
        return JSON.parse(sessionStorage.getItem(key) ?? 'null') ?? undefined
    } catch {
        return undefined
    }
}

export const AutoplayScreen = () => {
    const {t} = useT()
    const gameId = useGameId()
    const SAVED = savedPositionKey(gameId ?? 0)
    const navigate = useNavigate()
    const {data, error, missing, reload, setCall, setTrick} = useAutoplayGame(gameId)
    const [pos, setPos] = useState<Position>()
    const [direction, setDirection] = useState<'fwd' | 'back' | 'fade'>('fade')
    const [saving, setSaving] = useState(false)
    const [pending, setPending] = useState<number>()
    const stage = useRef<HTMLDivElement>(null)
    const firstStep = useRef(true)
    const latest = useRef<{data?: typeof data, pos?: Position}>({})
    const oneTapTimer = useRef<ReturnType<typeof setTimeout>>()
    const width = useWindowWidth()
    const toast = useToast()

    useEffect(() => {
        if (!data || pos) return
        const start = startPosition(data)
        const saved = readSaved(SAVED)
        const n = data.playerNames.length
        const usable = saved && saved.round >= 1 && rankOf(saved, n) <= rankOf(start, n)
        setPos(usable ? saved : start)
    }, [data, pos, SAVED])

    useEffect(() => {
        if (pos) sessionStorage.setItem(SAVED, JSON.stringify(pos))
    }, [pos, SAVED])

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

    latest.current = {data, pos}
    useEffect(() => () => clearTimeout(oneTapTimer.current), [])

    const players = data?.playerNames.length ?? 0
    const entry = data && pos && (pos.kind === 'call' || pos.kind === 'trick') ? entryState(data, pos) : undefined
    const ready = !!data && !!pos && !saving && canAdvance(data, pos)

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
            showError(toast, t('ap.toastTitle'), t('ap.toastText'))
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
            const {data: d, pos: p} = latest.current
            if (d && p && p.round === pos.round && p.kind === pos.kind && p.player === pos.player && canAdvance(d, p)) {
                go(next(p, d), 'fwd')
            }
        }, 380)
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
            <div className="autoplay apCentered"><SettingsMenu className="smCorner"/>
                <p>{missing ? t('err.gameNotFound') : t('end.unreachable')}</p>
                {!missing && <button className="apCta" onClick={reload}>{t('common.tryAgain')}</button>}
                <Link className="apCta secondary" to={missing ? '/' : `/game/${gameId}`}>{missing ? t('end.home') : t('end.backToTable')}</Link>
            </div>
        )
    }
    if (!data || !pos) {
        return <div className="autoplay apCentered"><SettingsMenu className="smCorner"/><Loading/></div>
    }
    if (players === 0) {
        return (
            <div className="autoplay apCentered"><SettingsMenu className="smCorner"/>
                <p>{t('end.noGame')}</p>
                <Link className="apCta" to="/setup">{t('end.setUp')}</Link>
            </div>
        )
    }

    if (pos.kind === 'end') {
        if (endScoresPending && scoresTimedOut) {
            return (
                <div className="autoplay apCentered"><SettingsMenu className="smCorner"/>
                    <p>{t('end.scoresMissing')}</p>
                    <button className="apCta" onClick={() => { retryScores(); reload() }}>{t('common.tryAgain')}</button>
                    <Link className="apCta secondary" to={`/game/${gameId}`}>{t('ap.openTable')}</Link>
                </div>
            )
        }
        if (endScoresPending) return <div className="autoplay apCentered"><SettingsMenu className="smCorner"/><Loading/></div>
        // the same screen the table ends on; a rematch starts again from the first deal, dealer already chosen
        // a rematch is a new game with its own id: autoplay opens on it, at its first deal
        return <WinnerScreen data={data} onRematched={(newGameId) => navigate(`/autoplay/${newGameId}`)}/>
    }

    const steps = stepsOf(players)
    // the rail only takes taps when every segment is at least 44px wide; on a phone the back arrow and swipe do the job
    const railTappable = (Math.min(width, 700) - 36 - 4 * (steps.length + 3)) / steps.length >= 44
    const index = stepIndex(pos, players)
    const dealer = dealerIn(data, pos.round)
    const isLastRound = pos.round >= lastRound(data)
    const name = entry ? data.playerNames[entry.player] : ''

    const stepLabel = (s: Position) => ({
        deal: t('ap.stepDeal'), call: t('ap.stepCall', {name: data.playerNames[orderOf(data, pos.round)[s.player]]}), play: t('ap.stepPlay'),
        trick: t('ap.stepTrick', {name: data.playerNames[orderOf(data, pos.round)[s.player]]}), recap: t('ap.stepScores'), end: ''
    }[s.kind])

    let cta: {label: ReactNode, disabled?: boolean, onClick: () => void, extra?: JSX.Element}
    switch (pos.kind) {
        case 'deal':
            cta = {label: t('ap.ctaDeal'), onClick: goNext}
            break
        case 'call':
        case 'trick': {
            const value = pending ?? entry?.value
            // the number comes first and the name is what gets cut, so a long name never hides what is being confirmed
            cta = {label: value === undefined ? t('ap.ctaPick')
                : <><span className="rest">{t(pos.kind === 'call' ? 'ap.ctaCallFor' : 'ap.ctaWonFor', {value})}&nbsp;</span><span className="nm">{name}</span></>, onClick: goNext}
            break
        }
        case 'play':
            cta = {label: t('ap.ctaPlayed'), onClick: goNext}
            break
        default:
            cta = {
                label: isLastRound ? t('ap.ctaFinish') : t('ap.ctaNext', {cards: t('unit.cards', {count: cardsIn(data, pos.round + 1)})}),
                onClick: goNext,
                extra: isLastRound ? undefined : <button className="apCta secondary" onClick={finishNow}>{t('end.endHere')}</button>
            }
    }
    cta.disabled = !ready

    return (
        <div className="autoplay" {...gestures}>
            <div className="apTop">
                <button className="apIcon" aria-label={t('ap.back')} disabled={!previous(pos, data) || saving} onClick={goBack}>
                    <Icon name="back"/>
                </button>
                <div className="apTitle">
                    <b>{t('ap.roundOf', {round: pos.round, total: lastRound(data) || '?'})}</b>
                    <span>{t('ap.cardsEach', {count: cardsIn(data, pos.round)})}{dealer ? t('ap.dealsSuffix', {name: data.playerNames[dealer - 1]}) : ''}</span>
                </div>
                <Link className="apIcon" to={`/game/${gameId}`} aria-label={t('ap.openTable')}>
                    <Icon name="table"/>
                </Link>
                <SettingsMenu/>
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
                    <div className="apRailLabel"><span>{stepLabel(pos)}</span><span>{t('ap.stepOf', {n: index + 1, total: steps.length})}</span></div>
            </>
            <div className="apViewWrap">
                <div key={stepKey} ref={stage} tabIndex={-1} role="region" aria-label={t('ap.regionAria', {step: stepLabel(pos), round: pos.round})}
                     className={`apView in-${direction}`}>
                    {pos.kind === 'deal' && <DealView data={data} pos={pos}/>}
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
