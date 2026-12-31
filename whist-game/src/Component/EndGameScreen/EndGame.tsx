import {useEffect, useState} from "react";
import {Link, useNavigate} from "react-router-dom";
import {useGameId} from "../../Utils/useGameId";
import {useAutoplayGame} from "../Autoplay/useAutoplayGame";
import {WinnerScreen} from "./WinnerScreen";
import {SettingsMenu} from "../SettingsMenu";
import {winnerResult} from "./winnerResult";
import {useScoresTimeout} from "./useScoresTimeout";
import "./Winner.css";

const Centered = ({children}: {children: React.ReactNode}) => <main className="winner wnCentered"><SettingsMenu className="smCorner"/>{children}</main>

// The end-of-game screen for a game played on the table. (Autoplay shows the same WinnerScreen itself.)
export const EndGame = () => {
    const gameId = useGameId()
    const {data, error, missing, reload} = useAutoplayGame(gameId)
    const navigate = useNavigate()
    // the table's End Game button can be pressed mid-game: then the player chooses to end it here or go back
    const [endAnyway, setEndAnyway] = useState(false)
    const result = data && winnerResult(data)

    // the server works the scores out a moment after the last trick: look again until they are there
    const waiting = !!result?.scoresPending
    const {timedOut, retry} = useScoresTimeout(waiting)
    useEffect(() => {
        if (!waiting || timedOut) return
        const timer = setInterval(reload, 800)
        return () => clearInterval(timer)
    }, [waiting, timedOut, reload])

    if ((error && !data) || (waiting && timedOut)) {
        return (
            <Centered>
                <p>{waiting && timedOut ? 'The scores did not come through.' : missing ? 'That game was not found.' : 'Could not reach the game.'}</p>
                {!missing && <button type="button" className="wnBtn pri" onClick={() => { retry(); reload() }}>Try again</button>}
                <Link className="wnBtn sec" to={missing ? '/' : `/game/${gameId}`}>{missing ? 'Home' : 'Back to the table'}</Link>
            </Centered>
        )
    }
    if (!data || !result) return <Centered><p>Loading…</p></Centered>
    if (data.playerNames.length === 0) {
        return (
            <Centered>
                <p>There is no game yet.</p>
                <Link className="wnBtn pri" to="/setup">Set up a game</Link>
            </Centered>
        )
    }
    if (waiting) return <Centered><p>Adding up the scores…</p></Centered>
    if (!result.finished && !endAnyway) {
        return (
            <Centered>
                <p><b>The game is not finished yet.</b></p>
                <p>{result.rounds} of {result.totalRounds || '?'} rounds played.</p>
                <Link className="wnBtn pri" to={`/game/${gameId}`}>Back to the table</Link>
                {result.rounds > 0 && <button type="button" className="wnBtn sec" onClick={() => setEndAnyway(true)}>End the game here</button>}
            </Centered>
        )
    }
    return <WinnerScreen data={data} onRematched={(newGameId) => navigate(`/game/${newGameId}`)}/>
}
