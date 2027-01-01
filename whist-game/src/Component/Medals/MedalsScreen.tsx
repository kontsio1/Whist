import React, {useCallback, useEffect, useMemo, useState} from "react";
import {loadCareerGames} from "../../Utils/careerData";
import {GameRows} from "../../Utils/gamesApi";
import {medalProgress} from "../../Utils/medals";
import {t, useT} from "../../i18n";
import {HistoryBar} from "../History/parts";
import {SeatAvatar} from "../screenParts";
import {Loading, useMinLoop} from "../Loaders/Loading";
import {MedalCabinet} from "./MedalCabinet";
import "../History/history.css";

interface Who { id: number, name: string }

/** Everybody who has played a finished game, the most games first. */
const playersOf = (games: GameRows[]): Who[] => {
    const seen = new Map<number, Who & { played: number }>()
    games.filter(g => g.status === 'finished').forEach(g => g.playerIds.forEach((id, i) => {
        const was = seen.get(id)
        seen.set(id, {id, name: g.names[i], played: (was?.played ?? 0) + 1})
    }))
    return Array.from(seen.values()).sort((a, b) => b.played - a.played || a.id - b.id)
}

/** The medal cabinet as a page of its own (part A mounts the same MedalCabinet in the landing and the career pages). */
export const MedalsScreen = ({load: loadGames = loadCareerGames}: { load?: () => Promise<GameRows[]> }) => {
    useT()
    const [games, setGames] = useState<GameRows[] | 'loading' | 'error'>('loading')
    const [chosen, setChosen] = useState<number | null>(null)
    const load = useCallback(() => {
        setGames('loading')
        loadGames().then(setGames, () => setGames('error'))
    }, [loadGames])
    useEffect(load, [load])

    const hold = useMinLoop(games === 'loading')
    const ready = Array.isArray(games) && !hold
    const players = useMemo(() => Array.isArray(games) ? playersOf(games) : [], [games])
    const who = players.find(p => p.id === chosen) ?? players[0]
    const earned = useMemo(() => ready && who ? medalProgress(who.id, games as GameRows[]).filter(p => p.tier > 0).length : 0, [ready, who, games])
    return (
        <main className={'scr hist medalsPage'}>
            <HistoryBar title={t('medals.cabinet')} sub={ready && who ? t('medals.earned', {count: earned, total: 9}) : ''} back={'/'}/>
            {!ready && (games === 'error' && !hold
                ? <div className={'hEmpty'} role={'alert'}><b>{t('medals.failed')}</b>{t('hist.checkConn')}
                    <button className={'btn pri'} onClick={load}>{t('common.tryAgain')}</button></div>
                : <div className={'hEmpty'}><Loading/></div>)}
            {ready && !who && <div className={'hEmpty'}><b>{t('medals.cabinet')}</b>{t('medals.noPlayers')}</div>}
            {ready && who && (
                <div className={'scroll'}>
                    <div className={'pick'} role={'group'} aria-label={t('medals.choose')}>
                        {players.map(p => (
                            <button key={p.id} aria-pressed={p.id === who.id} onClick={() => setChosen(p.id)}>
                                <SeatAvatar name={p.name} seat={p.id}/><span>{p.name}</span>
                            </button>
                        ))}
                    </div>
                    <MedalCabinet playerId={who.id} games={games as GameRows[]} playerName={who.name}/>
                </div>
            )}
        </main>
    )
}
