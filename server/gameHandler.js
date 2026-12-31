// The new endpoints for players and games (history, editing by id, statistics). See db/SCHEMA.md.
const {asyncHandler} = require("./asyncHandler")
const {httpError, parseId, parseEntryBody, validName, MAX_ID} = require("./rules")
const repo = require("./gameRepo")

const STATUSES = ["in_progress", "finished", "abandoned"]

/** ?limit (1..100, default 20) and ?offset (default 0), or a 400. */
function parsePaging(query) {
    const limit = query.limit === undefined ? 20 : Number(query.limit)
    const offset = query.offset === undefined ? 0 : Number(query.offset)
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw httpError(400, "limit must be a whole number from 1 to 100")
    if (!Number.isInteger(offset) || offset < 0 || offset > MAX_ID) throw httpError(400, "offset must be a whole number, 0 or more")
    return {limit, offset}
}

function parseStatus(query) {
    if (query.status === undefined) return undefined
    if (!STATUSES.includes(query.status)) throw httpError(400, `status must be one of ${STATUSES.join(", ")}`)
    return query.status
}

const bodyOf = req => (req.body !== null && typeof req.body === "object" && !Array.isArray(req.body)) ? req.body : {}

const getPlayers = asyncHandler(async (req, res) => {
    res.status(200).send(await repo.listPlayers())
})

const getPlayer = asyncHandler(async (req, res) => {
    res.status(200).send(await repo.getPlayer(parseId(req.params.id, "player id")))
})

// 201 with the new player, or 200 with the player that already has that name.
const postPlayer = asyncHandler(async (req, res) => {
    const {player, created} = await repo.createPlayer(validName(bodyOf(req).name))
    res.status(created ? 201 : 200).send(player)
})

const patchPlayer = asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, "player id")
    res.status(200).send(await repo.renamePlayer(id, validName(bodyOf(req).name)))
})

const getPlayerGames = asyncHandler(async (req, res) => {
    const playerId = parseId(req.params.id, "player id")
    await repo.getPlayer(playerId) // 404 for an unknown player
    res.status(200).send(await repo.listGames({...parsePaging(req.query), playerId, status: parseStatus(req.query)}))
})

const getGames = asyncHandler(async (req, res) => {
    res.status(200).send(await repo.listGames({...parsePaging(req.query), status: parseStatus(req.query)}))
})

const getGame = asyncHandler(async (req, res) => {
    res.status(200).send(await repo.getGame(parseId(req.params.id, "game id")))
})

// players: each an existing player id (number) or a name (string, re-used when that person is known).
const postGame = asyncHandler(async (req, res) => {
    const {players, firstToDeal} = bodyOf(req)
    if (!Array.isArray(players)) throw httpError(400, "players must be a list of player ids and/or names")
    const refs = players.map(p => {
        if (typeof p === "string") return {name: validName(p)}
        if (typeof p === "number") return {id: parseId(p, "player id")}
        throw httpError(400, "Each player must be an existing player id (number) or a name (text)")
    })
    const id = await repo.createGame(refs, firstToDeal === undefined ? 1 : firstToDeal)
    res.status(201).send(await repo.getGame(id))
})

const entryRoute = kind => asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id, "game id")
    res.status(200).send(await repo.writeEntry(gameId, kind, parseEntryBody(req.body)))
})

const getGameStats = asyncHandler(async (req, res) => {
    res.status(200).send(await repo.getGameStats(parseId(req.params.id, "game id")))
})

const getPlayerGameStats = asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id, "game id")
    res.status(200).send(await repo.getPlayerGameStats(gameId, parseId(req.params.playerId, "player id")))
})

module.exports = {
    getPlayers, getPlayer, postPlayer, patchPlayer, getPlayerGames, getGames, getGame, postGame,
    postGameCall: entryRoute("calls"), postGameTrick: entryRoute("tricks"), getGameStats, getPlayerGameStats,
}
