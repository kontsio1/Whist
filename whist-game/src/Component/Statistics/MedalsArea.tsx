import React, {useMemo, useState} from "react";
import {GameRows} from "../../Utils/gamesApi";
import {knownPlayers} from "../../Utils/career";
import {displayName, t} from "../../i18n";
import {SeatAvatar} from "../screenParts";
import {MedalCabinet} from "../Medals/MedalCabinet";
import "../Medals/medals.css";

/** The medal cabinet of a screen: with a `playerId` it is that player's (the career Records tab); without one the
 *  landing shows a picker of everybody with a finished game, most games first, and the chosen player's cabinet. */
export const MedalsArea = ({games, playerId, title}: { games: GameRows[], playerId?: number, title: string }) => {
    const players = useMemo(() => knownPlayers(games).filter(p => p.finished > 0).sort((a, b) => b.finished - a.finished || a.id - b.id), [games])
    const [chosen, setChosen] = useState<number | null>(null)
    const who = playerId !== undefined ? players.find(p => p.id === playerId) ?? {id: playerId, name: ''}
        : players.find(p => p.id === chosen) ?? players[0]
    return (
        <section className={'medalsArea'} aria-label={title}>
            <h3 className={'medalsTitle'}>{title}</h3>
            {!who && <div className={'card hubEmpty'}>{t('medals.noPlayers')}</div>}
            {who && playerId === undefined && (
                <div className={'pick'} role={'group'} aria-label={t('medals.choose')}>
                    {players.map(p => (
                        <button key={p.id} type={'button'} aria-pressed={p.id === who.id} onClick={() => setChosen(p.id)}>
                            <SeatAvatar name={displayName(p.name)} seat={p.id}/><span>{displayName(p.name)}</span>
                        </button>
                    ))}
                </div>
            )}
            {who && <MedalCabinet playerId={who.id} games={games} playerName={who.name ? displayName(who.name) : undefined}/>}
        </section>
    )
}
