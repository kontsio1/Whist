import React, {useCallback, useEffect, useState} from "react";
import {Link} from "react-router-dom";
import {getPlayerSummaries, PlayerSummary} from "../../Utils/gamesApi";
import {HistoryBar, HistoryTabs, LoadState, PlayerAvatar} from "./parts";
import {plural} from "./format";

/** The Players side of History: everybody who has played, most games first, with a search box. */
export const PlayersScreen = () => {
    const [players, setPlayers] = useState<PlayerSummary[] | 'loading' | 'error'>('loading')
    const [search, setSearch] = useState('')
    const load = useCallback(() => {
        setPlayers('loading')
        getPlayerSummaries().then(setPlayers, () => setPlayers('error'))
    }, [])
    useEffect(load, [load])

    const ready = Array.isArray(players)
    const q = search.trim().toLowerCase()
    const shown = ready ? players.filter(p => p.name.toLowerCase().includes(q)) : []
    return (
        <main className={'scr hist'}>
            <HistoryBar title={'History'} sub={ready ? plural(players.length, 'player') : ''} back={'/'}/>
            <HistoryTabs on={'players'}/>
            {!ready && <LoadState state={players} retry={load} what={'players'}/>}
            {ready && players.length === 0 && <div className={'hEmpty'}><b>No players yet</b>Players appear here once a game has been set up.</div>}
            {ready && players.length > 0 && (
                <div className={'scroll'}>
                    <input type={'search'} placeholder={'Find a player'} aria-label={'Find a player'} value={search} onChange={e => setSearch(e.target.value)}/>
                    {shown.map(p => (
                        <Link key={p.id} className={'card hCard hRow'} to={`/players/${p.id}`}>
                            <PlayerAvatar name={p.name} id={p.id} anonymised={p.anonymised}/>
                            <span className={'nm'}><span>{p.name}</span>
                                <small>{plural(p.gamesPlayed, 'game')} · {plural(p.wins, 'win')}</small></span>
                            <span className={'go'} aria-hidden>›</span>
                        </Link>
                    ))}
                    {shown.length === 0 && <div className={'hMore'}>No player matches.</div>}
                </div>
            )}
        </main>
    )
}
