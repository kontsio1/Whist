import api from "../api";
import {GameDetail, GameRows, toRows} from "./gamesApi";

// Career data for the Statistics hub, the career pages and the medals: every game the server holds, counted on the
// screen from stored calls, tricks and scores. Parts of the app only import `loadCareerGames` from here.

/** Every game (finished, abandoned and in progress), in the order played, one read of the server. Callers decide what
 *  counts: the hub and the medals use finished games only. */
export const loadCareerGames = async (): Promise<GameRows[]> =>
    (await api.get<GameDetail[]>('/career-games', {timeout: 20000})).data.map(toRows)
