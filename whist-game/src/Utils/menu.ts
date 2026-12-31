import {t} from "../i18n";
import {createGame, getGame} from "./gamesApi";
import {leadText, SavedGame} from "./savedGame";
import {rematchDealerSeat} from "./pastGames";

// What the main menu shows and does, worked out from the newest game on the server (see savedGame.ts).

/** A game is in progress when the newest game is neither finished nor abandoned. */
export const inProgress = (game: SavedGame | null): game is SavedGame => game !== null && !game.finished && !game.abandoned

/** The Ace: Resume while a game is in progress; otherwise Rematch of the newest game, or nothing to rematch yet. */
export type Ace = 'resume' | 'rematch' | 'none'
export const aceFor = (game: SavedGame | null): Ace => inProgress(game) ? 'resume' : game ? 'rematch' : 'none'

/** The line under the cards: the round and who leads, "No game in progress", or "No game yet" on a fresh server. */
export const statusText = (game: SavedGame | null): string => {
    if (!game) return t('menu.noGameYet')
    if (!inProgress(game)) return t('menu.noGame')
    const lead = leadText(game)
    const round = t('menu.round', {round: game.round, total: game.totalRounds})
    return lead ? t('menu.roundLead', {round, lead}) : round
}

/** Rematch: the same players in a fresh game, with the first deal one seat on (the same call Past games makes). */
export const startRematch = async (gameId: number): Promise<number> => {
    const game = await getGame(gameId)
    return (await createGame(game.players.map(p => p.playerId), rematchDealerSeat(game))).id
}
