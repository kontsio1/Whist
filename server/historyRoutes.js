// Routes for player pages, deleting, anonymising and editing a round. app.js mounts this one router. See db/SCHEMA.md.
const express = require("express")
const {asyncHandler} = require("./asyncHandler")
const {httpError, parseId, toInteger} = require("./rules")
const repo = require("./historyRepo")

const router = express.Router()
const send = (res, body, status = 200) => res.status(status).send(body)
const bodyOf = req => (req.body !== null && typeof req.body === "object" && !Array.isArray(req.body)) ? req.body : {}

// A call or tricks number: a whole number, or null (or absent) for "not entered".
function numberOrNull(value, what) {
    if (value === undefined || value === null) return null
    const n = toInteger(value)
    if (!Number.isInteger(n)) throw httpError(400, `${what} has to be a whole number or null`)
    return n
}

/** {entries: [{seat, calls, tricks}, ...]} -> the same with every field checked for its type (the rules are the repo's). */
function parseRoundBody(body) {
    const entries = body !== null && typeof body === "object" ? body.entries : undefined
    if (!Array.isArray(entries)) throw httpError(400, "entries must be a list with one {seat, calls, tricks} per player")
    return entries.map(e => {
        if (e === null || typeof e !== "object") throw httpError(400, "Each entry must be {seat, calls, tricks}")
        const seat = toInteger(e.seat)
        if (!Number.isInteger(seat) || seat < 1 || seat > 6) throw httpError(400, "Not a valid player key")
        return {seat, calls: numberOrNull(e.calls, "A call"), tricks: numberOrNull(e.tricks, "Tricks")}
    })
}

// players: the list with numbers, and one player's numbers (finished games only; see SCHEMA.md)
router.get("/player-stats", asyncHandler(async (req, res) => send(res, await repo.listPlayerSummaries())))
router.get("/players/:id/stats", asyncHandler(async (req, res) =>
    send(res, await repo.getPlayerStats(parseId(req.params.id, "player id")))))
router.get("/players/:id/delete-impact", asyncHandler(async (req, res) =>
    send(res, await repo.gamesThatWouldGo(parseId(req.params.id, "player id")))))
router.post("/players/:id/anonymise", asyncHandler(async (req, res) =>
    send(res, await repo.anonymisePlayer(parseId(req.params.id, "player id")))))
router.delete("/players/:id", asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, "player id")
    const confirm = req.query.confirmGames === undefined ? 0 : parseId(req.query.confirmGames, "confirmGames")
    send(res, await repo.deletePlayer(id, confirm))
}))

// games
router.delete("/games/:id", asyncHandler(async (req, res) => send(res, await repo.deleteGame(parseId(req.params.id, "game id")))))
router.post("/games/:id/abandon", asyncHandler(async (req, res) => send(res, await repo.abandonGame(parseId(req.params.id, "game id")))))
router.put("/games/:id/rounds/:roundNo", asyncHandler(async (req, res) =>
    send(res, await repo.saveRound(parseId(req.params.id, "game id"), parseId(req.params.roundNo, "round"), parseRoundBody(req.body)))))
router.delete("/games/:id/rounds/:roundNo", asyncHandler(async (req, res) =>
    send(res, await repo.clearRound(parseId(req.params.id, "game id"), parseId(req.params.roundNo, "round")))))
router.put("/games/:id/seats/:seat", asyncHandler(async (req, res) => {
    const seat = parseId(req.params.seat, "seat")
    if (seat > 6) throw httpError(400, "Not a valid seat")
    send(res, await repo.setSeatPlayer(parseId(req.params.id, "game id"), seat, parseId(bodyOf(req).playerId, "player id")))
}))

module.exports = router
