import api from "../api";
import {dealerPostRequest, user} from "../Constants";

/** Set on the error startGame throws when the players were saved but the first dealer could not be set. */
export const DEALER_NOT_SET = 'dealer'

/** Starts a game on the server: the players in seating order, then the first dealer. This replaces the saved game.
 *  `dealer` is the dealer's index in `names`; the server numbers its players from 1 in the order they were posted.
 *  Posting the players already gives the server a dealer table (player 1 deals), so a failure of the second call
 *  leaves a playable game with the wrong dealer: the dealer is tried twice, and a second failure is tagged. */
export const startGame = async (names: string[], dealer: number): Promise<void> => {
    const users: user[] = names.map(username => ({username}))
    await api.post('/users', users)
    const first: dealerPostRequest = {firstToDeal: dealer + 1}
    try {
        await api.post('/dealer', first)
    } catch {
        try {
            await api.post('/dealer', first)
        } catch (e) {
            throw Object.assign(e instanceof Error ? e : new Error('The first dealer could not be set'), {stage: DEALER_NOT_SET})
        }
    }
}
