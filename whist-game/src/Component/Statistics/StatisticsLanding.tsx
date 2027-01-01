import React, {useMemo, useState} from "react";
import {Link} from "react-router-dom";
import {GameRows} from "../../Utils/gamesApi";
import {allTime, finishedGames, seatRounds} from "../../Utils/career";
import {describeGame, leadText, winnerText} from "../../Utils/savedGame";
import {displayName, joinList, t, useT} from "../../i18n";
import {HistoryBar, LoadState} from "../History/parts";
import {SeatAvatar} from "../screenParts";
import {useMinLoop} from "../Loaders/Loading";
import {MedalsArea} from "./MedalsArea";
import {useCareerGames} from "./useCareerGames";
import "./statistics.css";

type Side = 'game' | 'all'

/** The game the landing calls "this game": the one in progress, or else the newest (the last one played or stopped). */
export const currentGame = (games: GameRows[]): GameRows | null => {
    const newest = (list: GameRows[]) => list.reduce<GameRows | null>((n, g) => !n || g.gameId > n.gameId ? g : n, null)
    return newest(games.filter(g => g.status === 'in_progress')) ?? newest(games)
}

/** A row of the standings: avatar, name, a bar as long as the points are to the leader's, the value. */
const BarRow = ({name, seat, width, value}: { name: string, seat: number, width: number, value: string }) => (
    <div className={'hubRow'}>
        <SeatAvatar name={name} seat={seat}/>
        <span className={'hubName'}>{name}</span>
        <span className={'hubMeter'} aria-hidden><i style={{width: `${Math.max(0, Math.min(100, width))}%`, background: `var(--s${seat % 6 + 1})`}}/></span>
        <b>{value}</b>
    </div>
)

const ThisGame = ({game}: { game: GameRows }) => {
    const saved = useMemo(() => describeGame(game.gameId, game.names, seatRounds(game), game.dealers), [game])
    const live = game.status === 'in_progress'
    const tag = live ? t('hub.live', {round: saved.round, total: saved.totalRounds})
        : game.status === 'abandoned' ? t('hub.lastGameStopped', {round: saved.round}) : t('hub.lastGame')
    const head = game.status === 'finished' ? winnerText(saved) : leadText(saved) || t('hub.noScores')
    return (
        <div className={'card hubPanel'}>
            <div className={'hubTag'}>{live && <span className={'hubDot'} aria-hidden/>}{tag}</div>
            <h2>{head}</h2>
            {saved.order.map(p => (
                <BarRow key={game.playerIds[p]} name={displayName(saved.names[p])} seat={p} width={saved.topTotal > 0 ? saved.totals[p] / saved.topTotal * 100 : 0}
                        value={String(saved.totals[p])}/>
            ))}
            <Link className={'btn pri'} to={`/stats/${game.gameId}`}>{t('hub.openGame')}</Link>
        </div>
    )
}

const AllTimePanel = ({games}: { games: GameRows[] }) => {
    const rows = useMemo(() => allTime(games), [games])
    const played = finishedGames(games).length
    if (rows.length === 0) {
        return <div className={'card hubPanel hubEmpty'}><b>{t('hub.noFinished')}</b>{t('hub.noFinishedText')}</div>
    }
    const leaders = rows.filter(r => r.rank === 1)
    const top = rows[0].wins
    return (
        <div className={'card hubPanel'}>
            <div className={'hubTag'}>{t('hub.gamesPlayed', {count: played})}</div>
            <h2>{t('hub.onTop', {count: leaders.length, who: joinList(leaders.map(r => displayName(r.name))), wins: t('unit.wins', {count: top})})}</h2>
            {rows.slice(0, 4).map(r => (
                <BarRow key={r.id} name={displayName(r.name)} seat={r.id} width={top > 0 ? r.wins / top * 100 : 0} value={t('unit.wins', {count: r.wins})}/>
            ))}
            <Link className={'btn pri'} to={'/all-time'}>{t('hub.openAllTime')}</Link>
        </div>
    )
}

/** The Statistics landing (the Statistics card of the menu): This game or All time at once, a button to the full page
 *  and the medal cabinet below. */
export const StatisticsLanding = () => {
    useT()
    const {state, reload} = useCareerGames()
    const [side, setSide] = useState<Side>('game')
    const hold = useMinLoop(state.status === 'loading')
    const ready = state.status === 'ready' && !hold
    const game = state.status === 'ready' ? currentGame(state.games) : null
    return (
        <main className={'scr hist hub'}>
            <HistoryBar title={t('nav.stats')} back={'/'}/>
            {!ready && <LoadState state={state.status === 'error' && !hold ? 'error' : 'loading'} retry={reload} what={'stats'}/>}
            {ready && state.status === 'ready' && (
                <div className={'scroll'}>
                    <div className={'hubSwitch'} role={'group'} aria-label={t('hub.switch')}>
                        <button type={'button'} aria-pressed={side === 'game'} onClick={() => setSide('game')}>{t('hub.thisGame')}</button>
                        <button type={'button'} aria-pressed={side === 'all'} onClick={() => setSide('all')}>{t('hub.allTime')}</button>
                    </div>
                    {side === 'game'
                        ? game ? <ThisGame game={game}/> : <div className={'card hubPanel hubEmpty'}><b>{t('hub.noGame')}</b>{t('hub.noGameText')}</div>
                        : <AllTimePanel games={state.games}/>}
                    <MedalsArea games={state.games} title={t('hub.medals')}/>
                </div>
            )}
        </main>
    )
}

