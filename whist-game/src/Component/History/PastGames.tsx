import React, {useCallback, useEffect, useRef, useState} from "react";
import {Link} from "react-router-dom";
import {GameSummary, getGames} from "../../Utils/gamesApi";
import {dateText, progressText, resultText, STATUS_LABEL} from "../../Utils/pastGames";
import {displayName, useT} from "../../i18n";
import {MenuLink, SeatAvatar} from "../screenParts";
import {Loading, useMinLoop} from "../Loaders/Loading";
import {HistoryTabs} from "./parts";
import "../screens.css";
import "./history.css";

const PAGE = 10

/** One page of games at a time, newest first: loading, failed (with Try again), or the games so far and how many there are. */
const usePastGames = () => {
    const [games, setGames] = useState<GameSummary[]>([])
    const [total, setTotal] = useState(0)
    const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
    const [more, setMore] = useState<'idle' | 'loading' | 'error'>('idle')
    const loaded = useRef(0)
    const alive = useRef(true)
    useEffect(() => () => { alive.current = false }, [])

    const load = useCallback(async (first: boolean) => {
        if (first) setState('loading'); else setMore('loading')
        try {
            const page = await getGames(PAGE, first ? 0 : loaded.current)
            if (!alive.current) return
            loaded.current = (first ? 0 : loaded.current) + page.games.length
            setGames(prev => first ? page.games : [...prev, ...page.games.filter(g => !prev.some(p => p.id === g.id))]) // a game made meanwhile can shift the pages
            setTotal(page.total)
            setState('ready'); setMore('idle')
        } catch (e) {
            console.error('Could not load the past games', e)
            if (!alive.current) return
            if (first) setState('error'); else setMore('error')
        }
    }, [])
    useEffect(() => { load(true) }, [load])
    return {games, total, state, more, retry: () => load(true), showMore: () => load(false)}
}

const GameCard = ({game}: { game: GameSummary }) => {
    const {t} = useT()
    const result = resultText(game.status, game.players)
    return (
        <Link className={'card pgCard'} to={`/history/${game.id}`}>
            <div className={'l1'}>
                <span>{dateText(game.startedAt)} · {progressText(game)}</span>
                <span className={`pill ${game.status}`}>{STATUS_LABEL[game.status]}</span>
            </div>
            <div className={'res'}>
                <span>{result ? result.text : t('hist.noRounds')}</span>
                {result && <span>{result.points}</span>}
            </div>
            <div className={'who'}>
                <span className={'stack'}>{game.players.map(p => <SeatAvatar key={p.seat} name={displayName(p.name)} seat={p.seat - 1} border={'2px solid var(--surface)'}/>)}</span>
                <span className={'names'}>{game.players.map(p => displayName(p.name)).join(', ')}</span>
            </div>
        </Link>
    )
}

/** The Past games list: every saved game, newest first, ten at a time. */
export const PastGames = () => {
    const {t} = useT()
    const {games, total, state: actual, more, retry, showMore} = usePastGames()
    const state = useMinLoop(actual === 'loading') ? 'loading' : actual
    return (
        <main className={'scr'}>
            <div className={'pgBar'}>
                <MenuLink className={'ib'}/>
                <div className={'ttl'}><b>{t('hist.title')}</b><span>{state === 'ready' && total > 0 ? t('hist.subtitle', {count: total}) : ''}</span></div>
                <span/>
            </div>
            <div className={'hist'}><HistoryTabs on={'games'}/></div>
            {state === 'loading' && <div className={'empty'}><Loading/></div>}
            {state === 'error' && (
                <div className={'empty'} role={'alert'}>
                    <b>{t('hist.cantLoadGames')}</b>{t('hist.checkConn')}
                    <button className={'btn pri'} onClick={retry}>{t('common.tryAgain')}</button>
                </div>
            )}
            {state === 'ready' && games.length === 0 && (
                <div className={'empty'}>
                    <b>{t('hist.noGames')}</b>{t('hist.noGamesText')}
                    <Link className={'btn pri'} to={'/setup'}>{t('hist.startGame')}</Link>
                </div>
            )}
            {state === 'ready' && games.length > 0 && (
                <div className={'scroll'}>
                    {games.map(g => <GameCard key={g.id} game={g}/>)}
                    {games.length < total && (
                        <button className={'btn sec'} onClick={showMore} disabled={more === 'loading'}>
                            {more === 'loading' ? t('common.loading') : t('hist.showMore', {count: Math.min(PAGE, total - games.length)})}
                        </button>
                    )}
                    {more === 'error' && <p className={'err'} role={'alert'}>{t('hist.moreFailed')}</p>}
                    <div className={'more'}>{t('hist.shown', {count: games.length, total})}</div>
                </div>
            )}
        </main>
    )
}
