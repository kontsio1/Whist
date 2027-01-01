import React from "react";
import {Route, Routes, useParams} from "react-router-dom";
import {PageNotFound} from "./Utils/PageNotFound";
import {Home} from "./Component/Home";
import {Rules} from "./Component/Rules";
import {GameSetup} from "./Component/GameSetup";
import {GameScreen} from "./Component/GameScreen/GameScreen";
import {Stats} from "./Component/EndGameScreen/Stats";
import {AutoplayScreen} from "./Component/Autoplay/AutoplayScreen";
import {EndGame} from "./Component/EndGameScreen/EndGame";
import {GoToLatestGame} from "./Component/GoToLatestGame";
import {PastGames} from "./Component/History/PastGames";
import {PastGameDetail} from "./Component/History/PastGameDetail";
import {PlayersScreen} from "./Component/History/PlayersScreen";
import {StatisticsLanding} from "./Component/Statistics/StatisticsLanding";
import {AllTime} from "./Component/Statistics/AllTime";
import {PlayerCareer} from "./Component/Statistics/PlayerCareer";
import {EditRound} from "./Component/History/EditRound";
import {MedalsScreen} from "./Component/Medals/MedalsScreen";
import {loadGamesOneByOne} from "./Component/Medals/devLoader";

/** Opens a screen afresh when the game in the address changes (a rematch goes from one game to the next). */
const PerGame = ({children}: { children: React.ReactNode }) => <React.Fragment key={useParams().gameId}>{children}</React.Fragment>

export const AppRoutes =(props: any)=>{
    return (
        <Routes>
            <Route path="/" element={<Home/>}/>
            <Route path="*" element={<PageNotFound/>}/>
            <Route path="/rules" element={<Rules/>} />
            <Route path="/setup" element={<GameSetup/>} />
            <Route path="/game" element={<GoToLatestGame screen="game"/>} />
            <Route path="/game/:gameId" element={<PerGame><GameScreen/></PerGame>} />
            <Route path="/autoplay" element={<GoToLatestGame screen="autoplay"/>} />
            <Route path="/autoplay/:gameId" element={<PerGame><AutoplayScreen/></PerGame>} />
            <Route path="/endGame" element={<GoToLatestGame screen="endGame"/>} />
            <Route path="/endGame/:gameId" element={<PerGame><EndGame/></PerGame>} />
            <Route path="/statistics" element={<StatisticsLanding/>} />
            <Route path="/all-time" element={<AllTime/>} />
            <Route path="/stats" element={<GoToLatestGame screen="stats"/>} />
            <Route path="/stats/:gameId/:player?" element={<Stats/>} />
            <Route path="/history" element={<PastGames/>} />
            <Route path="/history/:gameId" element={<PastGameDetail/>} />
            <Route path="/medals" element={<MedalsScreen load={loadGamesOneByOne}/>} />
            <Route path="/players" element={<PlayersScreen/>} />
            <Route path="/players/:playerId" element={<PlayerCareer/>} />
            <Route path="/history/:gameId/rounds/:roundNo/edit" element={<EditRound/>} />
        </Routes>
    )
}