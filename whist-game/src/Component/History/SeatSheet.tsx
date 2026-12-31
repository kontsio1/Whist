import React, {useEffect, useState} from "react";
import {GameDetail, getPlayers, messageOf, Player, setSeatPlayer} from "../../Utils/gamesApi";
import {BottomSheet} from "./BottomSheet";

/** "Who sat here?": the players not already in the game; picking one points the seat at them (the games' scores stay). */
export const SeatSheet = ({game, seat, onClose, onChanged}: { game: GameDetail, seat: number, onClose: () => void, onChanged: (g: GameDetail) => void }) => {
    const [players, setPlayers] = useState<Player[] | 'loading' | 'error'>('loading')
    const [error, setError] = useState('')
    useEffect(() => {
        let alive = true
        getPlayers().then(p => alive && setPlayers(p), () => alive && setPlayers('error'))
        return () => { alive = false }
    }, [])
    const current = game.players.find(p => p.seat === seat)
    const pick = async (p: Player) => {
        setError('')
        try { onChanged(await setSeatPlayer(game.id, seat, p.id)) } catch (e) { setError(messageOf(e, 'Could not change the player. Try again.')) }
    }
    const free = Array.isArray(players) ? players.filter(p => !game.players.some(g => g.playerId === p.id)) : []
    return (
        <BottomSheet title={'Who sat here?'} onClose={onClose}>
            <h2>Who sat here?</h2>
            <p>{current ? `${current.name} is replaced in this game only; its scores stay.` : ''}</p>
            {players === 'loading' && <p>Loading players…</p>}
            {players === 'error' && <div className={'hMsg'} role={'alert'}>Could not load the players.</div>}
            {Array.isArray(players) && free.length === 0 && <p>Everybody who has played is already in this game.</p>}
            {free.map(p => <button key={p.id} className={'hPick'} onClick={() => pick(p)}>{p.name}</button>)}
            {error && <div className={'hMsg'} role={'alert'}>{error}</div>}
            <button className={'btn sec'} onClick={onClose}>Cancel</button>
        </BottomSheet>
    )
}
