import React, {useMemo, useState} from "react";
import {Link} from "react-router-dom";
import {allTime, AllTimeRow, finishedGames, percent, RANKS, RankBy} from "../../Utils/career";
import {displayName, formatNumber, Key, t, useT} from "../../i18n";
import {HistoryBar, LoadState} from "../History/parts";
import {SeatAvatar} from "../screenParts";
import {useMinLoop} from "../Loaders/Loading";
import {useCareerGames} from "./useCareerGames";
import "./statistics.css";

const LABEL: Record<RankBy, Key> = {wins: 'allTime.wins', average: 'allTime.average', exact: 'allTime.exact', medals: 'allTime.medals'}

const valueText = (row: AllTimeRow, by: RankBy) =>
    by === 'wins' ? String(row.wins) : by === 'medals' ? String(row.medals) : by === 'average' ? formatNumber(row.average) : row.exact === null ? '–' : `${percent(row.exact)}%`

const PODIUM_HEIGHT = [92, 68, 52]

/** Everyone ranked across every finished game, by wins, average score or exact %: a podium, the list, a row opens the career. */
export const AllTime = () => {
    useT()
    const {state, reload} = useCareerGames()
    const [by, setBy] = useState<RankBy>('wins')
    const hold = useMinLoop(state.status === 'loading')
    const games = state.status === 'ready' ? state.games : null
    const rows = useMemo(() => games ? allTime(games, by) : [], [games, by])
    const ready = state.status === 'ready' && !hold
    const podium = [1, 0, 2].filter(k => k < rows.length) // second, first, third, as on a podium

    return (
        <main className={'scr hist hub'}>
            <HistoryBar title={t('allTime.title')} sub={games ? t('hub.gamesPlayed', {count: finishedGames(games).length}) : ''} back={'/statistics'}/>
            {!ready && <LoadState state={state.status === 'error' && !hold ? 'error' : 'loading'} retry={reload} what={'stats'}/>}
            {ready && rows.length === 0 && <div className={'hEmpty'}><b>{t('hub.noFinished')}</b>{t('hub.noFinishedText')}</div>}
            {ready && rows.length > 0 && (
                <div className={'scroll'}>
                    <div className={'hubSwitch hubSwitch4'} role={'group'} aria-label={t('allTime.rankBy')}>
                        {RANKS.map(r => <button key={r} type={'button'} aria-pressed={by === r} onClick={() => setBy(r)}>{t(LABEL[r])}</button>)}
                    </div>
                    <div className={'hubPodium'}>
                        {podium.map(k => {
                            const r = rows[k], name = displayName(r.name)
                            return (
                                <Link key={r.id} to={`/players/${r.id}`} aria-label={t('allTime.rowAria', {name, label: t(LABEL[by]), value: valueText(r, by)})}>
                                    <SeatAvatar name={name} seat={r.id}/>
                                    <b>{name}</b>
                                    <span style={{height: PODIUM_HEIGHT[k], background: `var(--s${r.id % 6 + 1})`}}><i aria-hidden>{r.rank}</i>{valueText(r, by)}</span>
                                </Link>
                            )
                        })}
                    </div>
                    {rows.map(r => {
                        const name = displayName(r.name)
                        return (
                            <Link key={r.id} className={'card hCard hRow hubRank'} to={`/players/${r.id}`}
                                  aria-label={t('allTime.rowAria', {name, label: t(LABEL[by]), value: valueText(r, by)})}>
                                <b className={'hubPos'}>{r.rank}</b>
                                <SeatAvatar name={name} seat={r.id}/>
                                <span className={'nm'}><span>{name}</span>
                                    <small>{t('allTime.detail', {games: t('unit.games', {count: r.games}), wins: t('unit.wins', {count: r.wins}), average: formatNumber(r.average)})}</small></span>
                                <b className={'hubVal'}>{valueText(r, by)}</b>
                                <span className={'go'} aria-hidden>›</span>
                            </Link>
                        )
                    })}
                </div>
            )}
        </main>
    )
}
