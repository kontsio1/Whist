import React, {useEffect, useState} from "react";
import {Navigate} from "react-router-dom";
import {getLatestGame} from "../Utils/gamesApi";
import {useT} from "../i18n";

type Screen = 'game' | 'endGame' | 'autoplay' | 'stats'

/** The address of a screen without a game id (/game, /stats ...): goes to the newest game, or home when there is none.
 *  These bare addresses are kept only for old bookmarks; the newest game may be finished (or, later, abandoned). */
export const GoToLatestGame = ({screen}: { screen: Screen }) => {
    const {t} = useT()
    const [target, setTarget] = useState<string>()
    useEffect(() => {
        let alive = true
        getLatestGame()
            .then(game => alive && setTarget(game ? `/${screen}/${game.id}` : '/'))
            .catch(() => alive && setTarget('/'))
        return () => { alive = false }
    }, [screen])
    return target ? <Navigate to={target} replace/> : <main className={'scr'} aria-busy><p style={{textAlign: 'center'}}>{t('common.loading')}</p></main>
}
