// The existing endpoints (/users, /dealer, /call, /trick, /calls, /tricks, /scores, /stats/:player). They keep their
// request and response shapes exactly and work on "the current game" (see currentGameId), so the UI sends no game id.
// The data itself lives in the normalised tables of gameRepo.js.
const {
    createGame, currentGameId, getGame, writeEntry, setFirstDealer,
} = require("./gameRepo")
const {httpError, parseEntryBody, MAX_PLAYERS, nameKey, validName} = require("./rules")
const {ConfusionMatrixFromData} = require("./Statistics/ConfusionMatrix")

async function currentGame() {
    const id = await currentGameId()
    return id === null ? null : getGame(id)
}

/** A wide row like the old tables had: {roundno, player1: n | null, ...}. */
function wideRow(game, roundNo, valueOf) {
    const row = {roundno: roundNo}
    game.players.forEach(p => { row[`player${p.seat}`] = valueOf(p.seat) })
    return row
}

/** The rows of the old roundsCalls / roundsTricks table: one per round that has any value of this kind. */
function wideRows(game, field) {
    return game.rounds
        .filter(r => r.entries.some(e => e[field] !== null))
        .map(r => wideRow(game, r.roundNo, seat => r.entries.find(e => e.seat === seat)[field]))
}

async function getUsersRepo() {
    const game = await currentGame()
    if (game === null || game.players.length === 0) {
        return Promise.reject({status: 404, msg: "Users table not Found"})
    }
    // id is the seat (1..n), as the old per-game table numbered them; username is the name as typed for this game
    const users = game.players.map(p => ({id: p.seat, username: p.nameInGame}))
    console.log("Users", users)
    return users
}

async function getRoundScoresRepo() {
    const game = await currentGame()
    if (game === null) return []
    // a round has a score row once it has both a calls row and a tricks row (same rule as before)
    return game.rounds
        .filter(r => r.entries.some(e => e.calls !== null) && r.entries.some(e => e.tricks !== null))
        .map(r => wideRow(game, r.roundNo, seat => r.entries.find(e => e.seat === seat).score))
}

async function getRoundCallsRepo() {
    const game = await currentGame()
    return game === null ? [] : wideRows(game, "calls")
}

async function getRoundTricksRepo() {
    const game = await currentGame()
    return game === null ? [] : wideRows(game, "tricks")
}

async function postEntry(kind, body) {
    const entry = parseEntryBody(body)
    // The current game is read just before the write: a game started in between would receive this one write on
    // the game just abandoned. Harmless (the UI starts a game, then plays it), so no extra lock.
    const gameId = await currentGameId()
    if (gameId === null) throw httpError(404, "No game found")
    await writeEntry(gameId, kind, entry)
}

async function postRoundCallRepo(playerObj) {
    console.log("postRoundCallRepo:", playerObj, "-playerObj")
    await postEntry("calls", playerObj)
}

async function postRoundTrickRepo(playerObj) {
    console.log("postRoundTrickRepo:", playerObj, "-playerObj")
    await postEntry("tricks", playerObj)
}

/** Starts a new game with these players (existing people are re-used by name); the game in progress is abandoned. */
async function postUsersRepo(users) {
    if (!Array.isArray(users)) throw httpError(400, "Send the players as a list: [{username}]")
    const names = users.map(user => user?.username)
    if (names.length === 0) return names
    if (names.length > MAX_PLAYERS) throw httpError(400, `A game can have at most ${MAX_PLAYERS} players`)
    names.forEach(validName)
    if (new Set(names.map(nameKey)).size !== names.length) throw httpError(400, "Player names must be different")
    console.log("Adding users")
    await createGame(names.map(name => ({name, nameAsEntered: name})), 1)
    console.log("Updating table structure")
    return names
}

async function getGameDealersRepo() {
    const game = await currentGame()
    if (game === null || game.rounds.length === 0) {
        return Promise.reject({status: 404, msg: "Dealer table not found"})
    }
    // dealerplayer is text, as it was in the old dealer table
    return game.rounds.map(r => ({roundno: r.roundNo, cards: r.cards, dealerplayer: String(r.dealerSeat)}))
}

async function postFirstDealerRepo(body) {
    try {
        const gameId = await currentGameId()
        if (gameId === null) throw new Error("no game")
        await setFirstDealer(gameId, Number(body?.firstToDeal))
    } catch (e) {
        console.log("Error occured while posting first dealer:", e)
        return Promise.reject({status: 500, msg: "Dealer table not created"})
    }
    return "Dealer Updated"
}

async function getEndOfGameStatistics(player) {
    try {
        const game = await currentGame()
        const calls = wideRows(game, "calls").map(row => row[player])
        const tricks = wideRows(game, "tricks").map(row => row[player])
        return ConfusionMatrixFromData(calls, tricks)
    } catch (e) {
        console.log(`Failed to evaluate confusion matrix for player:${player}`, e)
        return Promise.reject({status: 500, msg: "User stats could not be evaluated"})
    }
}

module.exports = {
    getUsersRepo,
    getRoundScoresRepo,
    getRoundCallsRepo,
    postUsersRepo,
    postRoundCallRepo,
    postRoundTrickRepo,
    getRoundTricksRepo,
    getGameDealersRepo,
    postFirstDealerRepo,
    getEndOfGameStatistics,
}
