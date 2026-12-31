import {useEffect, useMemo, useState} from "react";
import {Link} from "react-router-dom";
import {GameData} from "../Autoplay/autoplayFlow";
import {useReducedMotion} from "../Autoplay/useReducedMotion";
import {useRematch} from "./useRematch";
import {joinNames, ordinal, Standing, winnerResult} from "./winnerResult";
import "./Winner.css";

const COLOURS = ['#046865', '#694873', '#2e8f77', '#7a62c9', '#9c5b17', '#3d2f33']
const CONFETTI = ['#97d8c4', '#dcccff', '#694873', '#f6c453']
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

const Avatar = ({s, ring}: {s: Standing, ring?: boolean}) => (
    <span className={`wnAv${ring ? ' ring' : ''}`} style={{background: COLOURS[s.player % 6]}} aria-hidden="true">
        {Array.from(s.name)[0]?.toUpperCase() ?? '?'}
    </span>
)

// a short fall of paper; positions come from the index so a redraw does not shuffle them
const Confetti = () => {
    const [shown, setShown] = useState(true)
    useEffect(() => {
        const timer = setTimeout(() => setShown(false), 4500)
        return () => clearTimeout(timer)
    }, [])
    const pieces = useMemo(() => Array.from({length: 40}, (_, i) => ({
        left: (i * 37 % 97) + (i % 3), delay: (i * 29 % 12) / 10, colour: CONFETTI[i % 4]
    })), [])
    if (!shown) return null
    return <span style={{display: 'contents'}} data-testid="confetti" aria-hidden="true">{pieces.map((p, i) => (
        <i key={i} className="wnConf" style={{left: `${p.left}%`, background: p.colour, animationDelay: `${p.delay}s`}}/>
    ))}</span>
}

interface Props {
    data: GameData
    // where Rematch leads on once the new game is ready, and any tidying that has to happen first
    onRematched: () => void | Promise<void>
    onNewPlayers?: () => void
}

export const WinnerScreen = ({data, onRematched, onNewPlayers}: Props) => {
    const reduce = useReducedMotion()
    const result = useMemo(() => winnerResult(data), [data])
    const {rematch, busy, failed} = useRematch(data, onRematched)
    const {standings, winners, tied, margin, rounds} = result
    const podium = standings.slice(0, 3)
    // second place on the left, first in the middle, third on the right; players level for first stand side by side
    const levelAtTop = podium.length > 1 && podium[1].place === 1
    const arranged = levelAtTop ? podium : podium.length === 3 ? [podium[1], podium[0], podium[2]] : podium.length === 2 ? [podium[1], podium[0]] : podium
    const others = standings.slice(3)
    const draw = tied && winners.length === standings.length
    const lead = tied ? `tied on ${plural(winners[0].total, 'point')}` : `by ${plural(margin, 'point')}`
    // Rematch wipes the finished game (and its statistics), so the first tap only asks
    const [sure, setSure] = useState(false)
    useEffect(() => {
        if (!sure) return
        const timer = setTimeout(() => setSure(false), 5000)
        return () => clearTimeout(timer)
    }, [sure])
    const onRematch = () => {
        if (!sure) return setSure(true)
        setSure(false)
        rematch()
    }
    const names = winners.map((w) => w.name)
    return (
        <main className="winner" aria-label="Game over">
            {!reduce && <Confetti/>}
            <div className="wnHero">
                <div className="wnCrown" aria-hidden="true">{'\u{1F451}'.repeat(winners.length)}</div>
                <h1 className="wnTitle" title={joinNames(names)}>
                    {tied
                        ? <span className="wnTie">{draw ? 'It\u2019s a draw' : `${joinNames(names)} win`}</span>
                        : <><span className="wnName">{names[0]}</span><span className="wnWins">&nbsp;wins</span></>}
                </h1>
                <p className="wnSub">{lead} · {plural(rounds, 'round')}</p>
                <ol className="wnPodium" aria-label="Top three">
                    {arranged.map((s) => (
                        <li key={s.player} className="wnPod">
                            <Avatar s={s} ring/>
                            <span className="wnPodName" title={s.name}>{s.name}</span>
                            <div className="wnStep" style={{
                                ['--h' as string]: s.place === 1 ? 116 : s.place === 2 ? 82 : 60,
                                animationDelay: `${s.place === 1 ? 0.45 : s.place === 2 ? 0.15 : 0}s`
                            }}>
                                {s.total}<small>{ordinal(s.place)}</small>
                            </div>
                        </li>
                    ))}
                </ol>
            </div>
            <div className="wnScroll">
                {others.length > 0 && (
                    <ol className="wnOthers" aria-label="Other players">
                        {others.map((s) => (
                            <li key={s.player} className="wnCard">
                                <span className="wnPlace">{ordinal(s.place)}</span>
                                <Avatar s={s}/>
                                <span className="wnNm" title={s.name}>{s.name}</span>
                                <span className="wnNum">{s.total}</span>
                            </li>
                        ))}
                    </ol>
                )}
            </div>
            <div className="wnFoot">
                {failed && <p className="wnErr" role="alert">Could not start the rematch. Check the connection and try again.</p>}
                <button type="button" className="wnBtn pri" onClick={onRematch} disabled={busy}>
                    {busy ? 'Starting…' : sure ? 'Tap again: this clears the scoresheet' : 'Rematch, same players'}
                </button>
                <div className="wnDuo">
                    <Link className="wnBtn sec" to="/setup" onClick={onNewPlayers}>New players</Link>
                    <Link className="wnBtn alt" to="/stats">Statistics</Link>
                </div>
                <Link className="wnBtn plain" to="/game">See the scoresheet</Link>
            </div>
        </main>
    )
}
