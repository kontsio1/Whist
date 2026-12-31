import {useEffect, useMemo, useState} from "react";
import {Link} from "react-router-dom";
import {useT} from "../../i18n";
import {GameData} from "../Autoplay/autoplayFlow";
import {useReducedMotion} from "../Autoplay/useReducedMotion";
import {useRematch} from "./useRematch";
import {joinNames, ordinal, Standing, winnerResult} from "./winnerResult";
import {SHARE_COPY} from "./Share/shareCopy";
import {ShareIcon, ShareSheet} from "./Share/ShareSheet";
import "./Winner.css";
import {SettingsMenu} from "../SettingsMenu";

const COLOURS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)']
// the confetti is the same in both themes
const CONFETTI = ['#97d8c4', '#dcccff', '#694873', '#f6c453']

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
    // where Rematch leads on once the new game (its id) is ready
    onRematched: (newGameId: number) => void | Promise<void>
}

export const WinnerScreen = ({data, onRematched}: Props) => {
    const {t} = useT()
    const reduce = useReducedMotion()
    const result = useMemo(() => winnerResult(data), [data])
    const {rematch, busy, failed, confirming} = useRematch(data, onRematched)
    const [sharing, setSharing] = useState(false)
    const {standings, winners, tied, margin, rounds} = result
    const podium = standings.slice(0, 3)
    // second place on the left, first in the middle, third on the right; players level for first stand side by side
    const levelAtTop = podium.length > 1 && podium[1].place === 1
    const arranged = levelAtTop ? podium : podium.length === 3 ? [podium[1], podium[0], podium[2]] : podium.length === 2 ? [podium[1], podium[0]] : podium
    const others = standings.slice(3)
    const draw = tied && winners.length === standings.length
    const lead = tied ? t('win.tiedOn', {count: winners[0].total}) : t('win.by', {count: margin})
    const names = winners.map((w) => w.name)
    return (
        <main className="winner" aria-label={t('game.over')}>
            {!reduce && <Confetti/>}
            <SettingsMenu className="smCorner"/>
            <div className="wnHero">
                <div className="wnCrown" aria-hidden="true">{'\u{1F451}'.repeat(winners.length)}</div>
                <h1 className="wnTitle" title={joinNames(names)}>
                    {tied
                        ? <span className="wnTie">{draw ? t('win.draw') : t('win.tieWin', {names: joinNames(names)})}</span>
                        : <><span className="wnName">{names[0]}</span><span className="wnWins">&nbsp;{t('win.wins')}</span></>}
                </h1>
                <p className="wnSub">{t('win.sub', {lead, rounds: t('unit.rounds', {count: rounds})})}</p>
                <ol className="wnPodium" aria-label={t('win.top3')}>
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
                    <ol className="wnOthers" aria-label={t('win.others')}>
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
                {failed && <p className="wnErr" role="alert">{t('win.rematchFailed')}</p>}
                {confirming && <p className="wnErr" role="status">{t('win.confirming')}</p>}
                <button type="button" className="wnBtn pri" onClick={rematch} disabled={busy}>
                    {busy ? t('setup.starting') : confirming ? t('win.rematchAnyway') : t('win.rematch')}
                </button>
                <button type="button" className="wnBtn shr" onClick={() => setSharing(true)}><ShareIcon/>{SHARE_COPY.button}</button>
                <div className="wnDuo">
                    <Link className="wnBtn sec" to="/setup">{t('win.newPlayers')}</Link>
                    <Link className="wnBtn alt" to={`/stats/${data.gameId}`}>{t('nav.stats')}</Link>
                </div>
                <Link className="wnBtn plain" to={`/game/${data.gameId}`}>{t('win.scoresheet')}</Link>
            </div>
            {sharing && <ShareSheet data={data} onClose={() => setSharing(false)}/>}
        </main>
    )
}
