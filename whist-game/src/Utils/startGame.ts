import api from "../api";
import {dealerPostRequest, user} from "../Constants";

/** Starts a game on the server: the players in seating order, then the first dealer. This replaces the saved game.
 *  `dealer` is the dealer's index in `names`; the server numbers its players from 1 in the order they were posted. */
export const startGame = async (names: string[], dealer: number): Promise<void> => {
    const users: user[] = names.map(username => ({username}))
    await api.post('/users', users)
    const first: dealerPostRequest = {firstToDeal: dealer + 1}
    await api.post('/dealer', first)
}
