import React, {useCallback, useEffect, useState} from "react";
import {Link, useNavigate, useParams} from "react-router-dom";
import {GameDetail, GameSummary, getGame, getPlayerGames, getPlayerSummary, PlayerSummary} from "../../Utils/gamesApi";
import {problemOf} from "../../Utils/useGameId";
import {AnonymiseSheet, DeletePlayerSheets} from "./ConfirmSheets";
import {HistoryBar, LoadState} from "./parts";
import {useMinLoop} from "../Loaders/Loading";
import {displayName, t, useT} from "../../i18n";
import {gameDate, ordinal, placeOf, plural, STATUS_LABEL} from "./format";

const PAGE = 10

type Sheet = null | 'anonymise' | 'delete'

/** A game of this player: the date and, for a finished game, the place they came in. */
const resultOf = (game: GameSummary | GameDetail, playerId: number) => {
    const totals = game.players.map(p => p.totalScore)
    const i = game.players.findIndex(p => p.playerId === playerId)
    return {points: totals[i], place: placeOf(totals, i)}
}

/** Best or worst game of the player: the score, and when and where it was (looked up from the game). */
const BestWorst = ({label, pick, playerId}: { label: string, pick: { gameId: number, score: number } | null, playerId: number }) => {
    const [game, setGame] = useState<GameDetail | null>(null)
    useEffect(() => {
        let alive = true
        setGame(null)
        if (pick) getGame(pick.gameId).then(g => alive && setGame(g), () => undefined)
        return () => { alive = false }
    }, [pick])
    if (!pick) return <div className={'card'}>{label}<b>—</b></div>
    return (
        <Link className={'card'} to={`/history/${pick.gameId}`}>
            {label}<b>{pick.score}</b>
            <span>{game ? `${gameDate(game.startedAt)} · ${ordinal(resultOf(game, playerId).place)}` : ' '}</span>
        </Link>
    )
}

/** One player's page: their numbers (finished games only), best and worst game, every game newest first, and the
 *  two ways to remove them: anonymise (keeps every game) or delete (takes the games too). */
export const PlayerPage = () => {
    useT()
    const {playerId: param} = useParams()
    const id = param !== undefined && /^[1-9]\d{0,9}$/.test(param) ? Number(param) : null
    const navigate = useNavigate()
    const [player, setPlayer] = useState<PlayerSummary | 'loading' | 'error' | 'missing'>('loading')
    const [games, setGames] = useState<{ total: number, list: GameSummary[], more: 'idle' | 'loading' | 'error' }>({total: 0, list: [], more: 'idle'})
    const [sheet, setSheet] = useState<Sheet>(null)

    const load = useCallback(() => {
        if (id === null) return setPlayer('missing')
        setPlayer('loading')
        Promise.all([getPlayerSummary(id), getPlayerGames(id, PAGE)])
            .then(([p, page]) => { setGames({total: page.total, list: page.games, more: 'idle'}); setPlayer(p) },
                e => setPlayer(problemOf(e) === 'missing' ? 'missing' : 'error'))
    }, [id])
    useEffect(load, [load])

    const showMore = async () => {
        if (id === null) return
        setGames(g => ({...g, more: 'loading'}))
        try {
            const page = await getPlayerGames(id, PAGE, games.list.length)
            setGames(g => ({total: page.total, list: [...g.list, ...page.games], more: 'idle'}))
        } catch { setGames(g => ({...g, more: 'error'})) }
    }

    const hold = useMinLoop(player === 'loading')
    if (player === 'missing') {
        return (
            <main className={'scr hist'}><HistoryBar title={t('player.title')} back={'/players'}/>
                <div className={'hEmpty'}><b>{t('player.none')}</b>{t('player.noneText')}
                    <Link className={'btn pri'} to={'/players'}><span>{t('player.all')}</span></Link></div></main>
        )
    }
    if (hold || typeof player === 'string') {
        return <main className={'scr hist'}><HistoryBar title={t('player.title')} back={'/players'}/><LoadState state={player === 'error' && !hold ? 'error' : 'loading'} retry={load} what={'player'}/></main>
    }

    const p = player
    return (
        <main className={'scr hist'}>
            <HistoryBar title={displayName(p.name)} sub={p.anonymised ? t('player.anonSub') : plural(p.gamesPlayed, 'game')} back={'/players'}/>
            <div className={'scroll'}>
                <div className={'hTiles'}>
                    <div className={'hTile'}><b>{p.finishedGames}</b>{t('player.finished')}</div>
                    <div className={'hTile'}><b>{p.wins}</b>{t('player.winsLabel', {count: p.wins})}</div>
                    <div className={'hTile'}><b>{p.averageScore ?? '—'}</b>{t('player.average')}</div>
                </div>
                <div className={'hBw'}>
                    <BestWorst label={t('player.best')} pick={p.best} playerId={p.id}/>
                    <BestWorst label={t('player.worst')} pick={p.finishedGames > 1 ? p.worst : null} playerId={p.id}/>
                </div>
                <div className={'lbl'}>{t('player.gamesNewest')}</div>
                {games.list.map(g => {
                    const {points, place} = resultOf(g, p.id)
                    return (
                        <Link key={g.id} className={'card hCard'} to={`/history/${g.id}`}>
                            <div className={'hL1'}><span>{gameDate(g.startedAt)} · {plural(g.playerCount, 'player')}</span>
                                <span className={`hPill ${g.status}`}>{STATUS_LABEL[g.status]}</span></div>
                            <div className={'hRes'}>
                                <span>{g.status === 'finished' ? t('player.placeOf', {place: ordinal(place), count: g.playerCount}) : t('past.progress', {round: Math.min(g.roundsPlayed + 1, g.totalRounds), total: g.totalRounds})}</span>
                                <span>{points}</span>
                            </div>
                        </Link>
                    )
                })}
                {games.list.length === 0 && <div className={'hMore'}>{t('player.noGames')}</div>}
                {games.list.length < games.total && (
                    <button className={'btn sec'} onClick={showMore} disabled={games.more === 'loading'}>{t('hist.showMore', {count: Math.min(PAGE, games.total - games.list.length)})}</button>
                )}
                {games.more === 'error' && <div className={'hMore redText'} role={'alert'}>{t('player.moreFailed')}</div>}
                {games.total > 0 && <div className={'hMore'}>{t('hist.shown', {count: games.list.length, total: games.total})}</div>}
            </div>
            <div className={'foot'}>
                <div className={'duo'}>
                    {!p.anonymised && <button className={'btn sec'} onClick={() => setSheet('anonymise')}>{t('sheet.anonymise')}</button>}
                    <button className={'btn sec redText'} onClick={() => setSheet('delete')}>{t('sheet.deletePlayer')}</button>
                </div>
            </div>
            {sheet === 'anonymise' && <AnonymiseSheet player={p} onClose={() => setSheet(null)} onDone={() => { setSheet(null); load() }}/>}
            {sheet === 'delete' && <DeletePlayerSheets player={p} onClose={() => setSheet(null)} onAnonymise={() => setSheet('anonymise')}
                                                       onDeleted={() => navigate('/players', {replace: true})}/>}
        </main>
    )
}
