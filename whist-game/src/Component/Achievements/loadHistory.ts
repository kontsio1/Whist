import {loadCareerGames} from "../../Utils/careerData";
import {GameRows, getGames, loadGameRows} from "../../Utils/gamesApi";

// TEMPORARY fallback: until part A's `/career-games` endpoint is in this build, read the games one at a time.
// Once it lands, `loadCareerGames` answers and the fallback (and this file) can go.
const perGame = async (): Promise<GameRows[]> => {
    const games: GameRows[] = []
    for (let offset = 0; ; offset += 50) {
        const page = await getGames(50, offset)
        for (const g of page.games) games.push(await loadGameRows(g.id))
        if (offset + 50 >= page.total || page.games.length === 0) break
    }
    return games.reverse() // the list is newest first
}

/** Every game the server holds, in the order played. */
export const loadHistory = (): Promise<GameRows[]> => loadCareerGames().catch(() => perGame())
