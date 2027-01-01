import {useEffect, useState} from "react";
import {Link, useNavigate} from "react-router-dom";
import {useT} from "../../i18n";
import {useGameId} from "../../Utils/useGameId";
import {useAutoplayGame} from "../Autoplay/useAutoplayGame";
import {WinnerScreen} from "./WinnerScreen";
import {Loading, useMinLoop} from "../Loaders/Loading";
import {winnerResult} from "./winnerResult";
import {useScoresTimeout} from "./useScoresTimeout";
import {AchievementLayer} from "../Achievements/AchievementLayer";
import {useEndMedals} from "../Achievements/useAchievements";
import "./Winner.css";

const Centered = ({children}: {children: React.ReactNode}) => <main className="winner wnCentered">{children}</main>

// The end-of-game screen for a game played on the table. (Autoplay shows the same WinnerScreen itself.)
export const EndGame = () => {
    const {t} = useT()
    const gameId = useGameId()
    const {data, error, missing, reload} = useAutoplayGame(gameId)
    const navigate = useNavigate()
    // the table's End Game button can be pressed mid-game: then the player chooses to end it here or go back
    const [endAnyway, setEndAnyway] = useState(false)
    const result = data && winnerResult(data)
    const medals = useEndMedals(gameId, !!result?.finished && !result.scoresPending)

    // the server works the scores out a moment after the last trick: look again until they are there
    const waiting = !!result?.scoresPending
    const {timedOut, retry} = useScoresTimeout(waiting)
    const hold = useMinLoop(!data || !result || (waiting && !timedOut))
    useEffect(() => {
        if (!waiting || timedOut) return
        const timer = setInterval(reload, 800)
        return () => clearInterval(timer)
    }, [waiting, timedOut, reload])

    if ((error && !data) || (waiting && timedOut)) {
        return (
            <Centered>
                <p>{waiting && timedOut ? t('end.scoresMissing') : missing ? t('err.gameNotFound') : t('end.unreachable')}</p>
                {!missing && <button type="button" className="wnBtn pri" onClick={() => { retry(); reload() }}>{t('common.tryAgain')}</button>}
                <Link className="wnBtn sec" to={missing ? '/' : `/game/${gameId}`}>{missing ? t('end.home') : t('end.backToTable')}</Link>
            </Centered>
        )
    }
    if (!data || !result || hold) return <Centered><Loading/></Centered>
    if (data.playerNames.length === 0) {
        return (
            <Centered>
                <p>{t('end.noGame')}</p>
                <Link className="wnBtn pri" to="/setup">{t('end.setUp')}</Link>
            </Centered>
        )
    }
    if (waiting) return <Centered><Loading/></Centered>
    if (!result.finished && !endAnyway) {
        return (
            <Centered>
                <p><b>{t('end.notFinished')}</b></p>
                <p>{t('end.roundsPlayed', {played: result.rounds, total: result.totalRounds || '?'})}</p>
                <Link className="wnBtn pri" to={`/game/${gameId}`}>{t('end.backToTable')}</Link>
                {result.rounds > 0 && <button type="button" className="wnBtn sec" onClick={() => setEndAnyway(true)}>{t('end.endHere')}</button>}
            </Centered>
        )
    }
    return <><WinnerScreen data={data} onRematched={(newGameId) => navigate(`/game/${newGameId}`)}/><AchievementLayer events={medals}/></>
}
