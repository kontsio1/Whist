import React, {useCallback, useEffect, useState} from "react";
import {Link} from "react-router-dom";
import {getPlayerSummaries, PlayerSummary} from "../../Utils/gamesApi";
import {HistoryBar, HistoryTabs, LoadState, PlayerAvatar} from "./parts";
import {useMinLoop} from "../Loaders/Loading";
import {displayName, t, useT} from "../../i18n";
import {plural} from "./format";

/** The Players side of History: everybody who has played, most games first, with a search box. */
export const PlayersScreen = () => {
    useT()
    const [players, setPlayers] = useState<PlayerSummary[] | 'loading' | 'error'>('loading')
    const [search, setSearch] = useState('')
    const load = useCallback(() => {
        setPlayers('loading')
        getPlayerSummaries().then(setPlayers, () => setPlayers('error'))
    }, [])
    useEffect(load, [load])

    const hold = useMinLoop(players === 'loading')
    const ready = Array.isArray(players) && !hold
    const q = search.trim().toLowerCase()
    const shown = ready ? players.filter(p => displayName(p.name).toLowerCase().includes(q)) : []
    return (
        <main className={'scr hist'}>
            <HistoryBar title={t('hist.title')} sub={ready ? plural(players.length, 'player') : ''} back={'/'}/>
            <HistoryTabs on={'players'}/>
            {!ready && <LoadState state={players === 'error' && !hold ? 'error' : 'loading'} retry={load} what={'players'}/>}
            {ready && players.length === 0 && <div className={'hEmpty'}><b>{t('players.none')}</b>{t('players.noneText')}</div>}
            {ready && players.length > 0 && (
                <div className={'scroll'}>
                    <input type={'search'} placeholder={t('players.find')} aria-label={t('players.find')} value={search} onChange={e => setSearch(e.target.value)}/>
                    {shown.map(p => (
                        <Link key={p.id} className={'card hCard hRow'} to={`/players/${p.id}`}>
                            <PlayerAvatar name={displayName(p.name)} id={p.id} anonymised={p.anonymised}/>
                            <span className={'nm'}><span>{displayName(p.name)}</span>
                                <small>{plural(p.gamesPlayed, 'game')} · {plural(p.wins, 'win')}</small></span>
                            <span className={'go'} aria-hidden>›</span>
                        </Link>
                    ))}
                    {shown.length === 0 && <div className={'hMore'}>{t('players.noMatch')}</div>}
                </div>
            )}
        </main>
    )
}
