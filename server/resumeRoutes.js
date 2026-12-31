// Resuming a saved game: POST /games/:id/resume. Kept apart from gameHandler/gameRepo so the history routes stay small.
const express = require("express")
const {asyncHandler} = require("./asyncHandler")
const {httpError, parseId} = require("./rules")
const repo = require("./gameRepo")

/**
 * Makes a game the one in progress again. The game that was in progress, if another, is kept as abandoned (nothing is
 * erased), in the same transaction, so there is never a moment with two games in progress or none. A game already in
 * progress is left as it is. A finished game cannot be resumed (Rematch starts a new one).
 */
async function resumeGame(gameId) {
    await repo.withTransaction(async client => {
        await client.query("SELECT pg_advisory_xact_lock($1)", [repo.NEW_GAME_LOCK])
        const {rows} = await client.query("SELECT status FROM games WHERE id = $1 FOR UPDATE", [gameId])
        if (rows.length === 0) throw httpError(404, "Game not found")
        if (rows[0].status === "finished") throw httpError(409, "A finished game cannot be resumed")
        if (rows[0].status === "in_progress") return
        await client.query("UPDATE games SET status = 'abandoned', updated_at = now() WHERE status = 'in_progress'")
        await client.query("UPDATE games SET status = 'in_progress', updated_at = now() WHERE id = $1", [gameId])
    })
    return repo.getGame(gameId)
}

const router = express.Router()
router.post("/games/:id/resume", asyncHandler(async (req, res) => {
    res.status(200).send(await resumeGame(parseId(req.params.id, "game id")))
}))

module.exports = router
