// TEMPORARY dev helper, removed at landing with the /medals route: part A's loadCareerGames calls a server endpoint
// (/career-games) that is not in this branch, so the /medals page here fetches every game one at a time instead.
import {GameRows, getGames, loadGameRows} from "../../Utils/gamesApi";

const PAGE = 100 // the most the server gives at once

export const loadGamesOneByOne = async (): Promise<GameRows[]> => {
    const ids: number[] = []
    for (let offset = 0; ; offset += PAGE) {
        const page = await getGames(PAGE, offset)
        ids.push(...page.games.map(g => g.id))
        if (offset + PAGE >= page.total || page.games.length === 0) break
    }
    return Promise.all(ids.reverse().map(loadGameRows)) // the server lists newest first
}
