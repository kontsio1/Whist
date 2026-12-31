import React, {useState} from "react";
import {Link, useNavigate} from "react-router-dom";
import {Skeleton} from "@chakra-ui/react";
import {SavedGame, winnerText} from "../Utils/savedGame";
import {useSavedGame} from "../Utils/useSavedGame";
import {REPLACE_CONFIRMED} from "./GameSetup";
import {ReplaceGameSheet} from "./ReplaceGameSheet";
import {SeatAvatar} from "./screenParts";
import {SettingsMenu} from "./SettingsMenu";
import "./screens.css";

const cardsText = (cards: number) => `${cards} card${cards === 1 ? '' : 's'}`

/** The card for the game on the server: where it stands, who leads, and the way back into it. */
const ResumeCard = ({game}: { game: SavedGame }) => (
    <div className={'resume'}>
        <small>{game.finished ? 'Game finished' : 'Game in progress'}</small>
        <h3>{game.finished ? winnerText(game) : `Round ${game.round} of ${game.totalRounds} · ${cardsText(game.cards)}`}</h3>
        <div className={'standings'}>
            {game.order.map(p => (
                <div className={'li'} key={p}>
                    <span className={'rank'}>{game.ranks[p]}</span>
                    <SeatAvatar name={game.names[p]} seat={p} border={'2px solid var(--on-fill)'}/>
                    <span className={'nm'}>{game.names[p]}</span>
                    <span className={'num'}>{game.totals[p]}</span>
                </div>
            ))}
        </div>
        <Link className={'btn'} to={game.finished ? `/endGame/${game.id}` : `/game/${game.id}`}>
            <span>{game.finished ? 'See the result' : 'Resume game'}</span>
        </Link>
    </div>
)

/** The landing page: resume the newest game, or start a new one (a game in progress is kept as abandoned, and it says so). */
export const Home = () => {
    const navigate = useNavigate()
    const {state, reload} = useSavedGame()
    const [asking, setAsking] = useState<SavedGame | null>(null)
    const game = state.status === 'ready' ? state.game : null

    const onNew = () => {
        if (game && !game.finished) setAsking(game)
        else navigate('/setup')
    }

    return (
        <main className={'scr'}>
            <SettingsMenu className={'smCorner'}/>
            <div className={'brand'}>
                <h2>Whiiist</h2>
                <p className={'sub'}>Keep score, not paper</p>
            </div>
            <div className={'scroll homeScroll'}>
                {state.status === 'loading' && (
                    <div aria-busy role={'status'} aria-label={'Looking for a saved game'}>
                        <Skeleton height={'200px'} borderRadius={'22px'}/>
                    </div>
                )}
                {state.status === 'error' && (
                    <div className={'card'} style={{textAlign: 'center', padding: '24px 16px'}} role={'alert'}>
                        <p style={{margin: '0 0 12px'}}>Could not reach the server, so a saved game cannot be shown.</p>
                        <button className={'btn sec'} onClick={reload}>Try again</button>
                    </div>
                )}
                {state.status === 'ready' && game && <ResumeCard game={game}/>}
                {state.status === 'ready' && !game && (
                    <div className={'card'} style={{textAlign: 'center', padding: '34px 16px'}}>
                        No game in progress.<br/>Add 2 to 6 players and deal.
                    </div>
                )}
            </div>
            <div className={'foot'}>
                <button className={`btn ${game ? 'sec' : 'pri'}`} onClick={onNew} disabled={state.status === 'loading'}>New game</button>
                <div className={'links'} style={{marginTop: 0}}>
                    <Link className={'btn sec'} to={'/history'}>Past games</Link>
                    <Link className={'btn sec'} to={'/stats'}>Statistics</Link>
                    <Link className={'btn sec'} to={'/players'}>Players</Link>
                    <Link className={'btn sec'} to={'/rules'}>Rules</Link>
                </div>
            </div>
            <ReplaceGameSheet game={asking} onBack={() => setAsking(null)}
                              onStart={() => { setAsking(null); navigate('/setup', {state: REPLACE_CONFIRMED}) }}/>
        </main>
    )
}
