import {Route, Routes} from "react-router-dom";
import {PageNotFound} from "./Utils/PageNotFound";
import {Home} from "./Component/Home";
import {Rules} from "./Component/Rules";
import {GameSetup} from "./Component/GameSetup";
import {GameScreen} from "./Component/GameScreen/GameScreen";
import {Stats} from "./Component/EndGameScreen/Stats";
import {AutoplayScreen} from "./Component/Autoplay/AutoplayScreen";
import {EndGame} from "./Component/EndGameScreen/EndGame";
import {GoToLatestGame} from "./Component/GoToLatestGame";

export const AppRoutes =(props: any)=>{
    return (
        <Routes>
            <Route path="/" element={<Home/>}/>
            <Route path="*" element={<PageNotFound/>}/>
            <Route path="/rules" element={<Rules/>} />
            <Route path="/setup" element={<GameSetup/>} />
            <Route path="/game" element={<GoToLatestGame screen="game"/>} />
            <Route path="/game/:gameId" element={<GameScreen/>} />
            <Route path="/autoplay" element={<AutoplayScreen/>} />
            <Route path="/endGame" element={<EndGame/>} />
            <Route path="/stats/:player?" element={<Stats/>} />
        </Routes>
    )
}