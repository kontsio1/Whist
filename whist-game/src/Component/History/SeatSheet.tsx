import React, {useEffect, useState} from "react";
import {GameDetail, getPlayers, messageOf, Player, setSeatPlayer} from "../../Utils/gamesApi";
import {displayName, t, useT} from "../../i18n";
import {BottomSheet} from "./BottomSheet";
import {Loading, useMinLoop} from "../Loaders/Loading";

/** "Who sat here?": the players not already in the game; picking one points the seat at them (the games' scores stay). */
export const SeatSheet = ({game, seat, onClose, onChanged}: { game: GameDetail, seat: number, onClose: () => void, onChanged: (g: GameDetail) => void }) => {
    useT()
    const [players, setPlayers] = useState<Player[] | 'loading' | 'error'>('loading')
    const [error, setError] = useState('')
    useEffect(() => {
        let alive = true
        getPlayers().then(p => alive && setPlayers(p), () => alive && setPlayers('error'))
        return () => { alive = false }
    }, [])
    const hold = useMinLoop(players === 'loading')
    const current = game.players.find(p => p.seat === seat)
    const pick = async (p: Player) => {
        setError('')
        try { onChanged(await setSeatPlayer(game.id, seat, p.id)) } catch (e) { setError(messageOf(e, t('seat.changeFailed'))) }
    }
    const free = Array.isArray(players) ? players.filter(p => !game.players.some(g => g.playerId === p.id)) : []
    return (
        <BottomSheet title={t('seat.title')} onClose={onClose}>
            <h2>{t('seat.title')}</h2>
            <p>{current ? t('seat.replaced', {name: displayName(current.name)}) : ''}</p>
            {hold && <Loading/>}
            {!hold && players === 'error' && <div className={'hMsg'} role={'alert'}>{t('seat.loadFailed')}</div>}
            {!hold && Array.isArray(players) && free.length === 0 && <p>{t('seat.everybody')}</p>}
            {!hold && free.map(p => <button key={p.id} className={'hPick'} onClick={() => pick(p)}>{displayName(p.name)}</button>)}
            {error && <div className={'hMsg'} role={'alert'}>{error}</div>}
            <button className={'btn sec'} onClick={onClose}>{t('common.cancel')}</button>
        </BottomSheet>
    )
}
