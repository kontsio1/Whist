// Player pages, deleting, anonymising and editing a whole round. Everything that writes runs in one transaction, so a
// failure leaves nothing half done; deletes remove child rows first, so nothing is left pointing at a deleted row.
const db = require("./db/connection")
const {httpError, nameKey, entryScore} = require("./rules")
const {withTransaction, getGame, getPlayer} = require("./gameRepo")

const ANONYMOUS_NAME = /^former player \d+$/

const isAnonymised = name => ANONYMOUS_NAME.test(nameKey(name))

// ---------------------------------------------------------------- statistics (finished games only, from the raw rows)

// One row per player per finished game: the player's total and whether it was the highest total (a tie wins for each).
const FINISHED_RESULTS = `
    WITH totals AS (
        SELECT g.id AS game_id, gp.player_id, COALESCE(SUM(e.score), 0)::int AS total
        FROM games g
        JOIN game_players gp ON gp.game_id = g.id
        LEFT JOIN round_entries e ON e.game_id = g.id AND e.seat = gp.seat
        WHERE g.status = 'finished'
        GROUP BY g.id, gp.player_id),
    results AS (
        SELECT t.game_id, t.player_id, t.total, t.total = max(t.total) OVER (PARTITION BY t.game_id) AS won FROM totals t)`

const round1 = n => Math.round(n * 10) / 10

function statsFrom(results, gamesPlayed) {
    const stats = {gamesPlayed, finishedGames: results.length, wins: results.filter(r => r.won).length,
        averageScore: null, best: null, worst: null}
    if (results.length > 0) {
        stats.averageScore = round1(results.reduce((sum, r) => sum + r.total, 0) / results.length)
        const byScore = [...results].sort((a, b) => b.total - a.total || b.game_id - a.game_id) // newest first on a tie
        stats.best = {gameId: byScore[0].game_id, score: byScore[0].total}
        const low = byScore[byScore.length - 1]
        stats.worst = {gameId: low.game_id, score: low.total}
    }
    return stats
}

/** One player's numbers over their finished games (games played counts every game they sat in). */
async function getPlayerStats(playerId) {
    const player = await getPlayer(playerId) // 404 for an unknown player
    const {rows} = await db.query(`${FINISHED_RESULTS} SELECT * FROM results WHERE player_id = $1`, [playerId])
    return {playerId, name: player.name, anonymised: isAnonymised(player.name), ...statsFrom(rows, player.gamesPlayed)}
}

/** Every player with their games played, finished games, wins and average: the Players list, most games first. */
async function listPlayerSummaries() {
    const [players, results] = await Promise.all([
        db.query(`SELECT p.id, p.name, (SELECT count(*)::int FROM game_players gp WHERE gp.player_id = p.id) AS games_played FROM players p`),
        db.query(`${FINISHED_RESULTS} SELECT * FROM results`),
    ])
    return players.rows.map(p => ({
        id: p.id, name: p.name, anonymised: isAnonymised(p.name),
        ...statsFrom(results.rows.filter(r => r.player_id === p.id), p.games_played),
    })).sort((a, b) => b.gamesPlayed - a.gamesPlayed || a.name.localeCompare(b.name) || a.id - b.id)
}

// ---------------------------------------------------------------- deleting

const gamesOfPlayer = async (q, playerId) =>
    (await q.query(`SELECT g.id, g.status FROM games g WHERE g.id IN (SELECT game_id FROM game_players WHERE player_id = $1) ORDER BY g.id`, [playerId])).rows

/** Removes a game and everything that belongs to it, children first. Run inside a transaction. */
async function removeGame(client, gameId) {
    await client.query("DELETE FROM round_entries WHERE game_id = $1", [gameId])
    await client.query("DELETE FROM rounds WHERE game_id = $1", [gameId])
    await client.query("DELETE FROM game_players WHERE game_id = $1", [gameId])
    await client.query("DELETE FROM games WHERE id = $1", [gameId])
}

/** Deletes a game, its rounds, calls and tricks. A game being played is refused (abandon it first). */
async function deleteGame(gameId) {
    return withTransaction(async client => {
        const {rows} = await client.query("SELECT status FROM games WHERE id = $1 FOR UPDATE", [gameId])
        if (rows.length === 0) throw httpError(404, "Game not found")
        if (rows[0].status === "in_progress") throw httpError(409, "A game being played cannot be deleted. Abandon it first.")
        await removeGame(client, gameId)
        return {deleted: true, gameId}
    })
}

/** The games deleting this player would take with them (the player's own), for the confirmation. */
async function gamesThatWouldGo(playerId) {
    await getPlayer(playerId)
    const games = await gamesOfPlayer(db, playerId)
    return {playerId, games: games.length, inProgress: games.some(g => g.status === "in_progress")}
}

/**
 * Deletes a player. A player with games needs `confirmGames` equal to how many games will go with them (those games
 * are deleted for everybody who sat in them); a stale or missing number is refused with the real one. A player in
 * the game being played is refused.
 */
async function deletePlayer(playerId, confirmGames) {
    return withTransaction(async client => {
        const {rows} = await client.query("SELECT id FROM players WHERE id = $1 FOR UPDATE", [playerId])
        if (rows.length === 0) throw httpError(404, "Player not found")
        // lock their games too (in id order), so an edit or a resume running at the same moment waits for this delete
        // instead of adding rows under it; the statuses are read after the lock
        const ids = (await gamesOfPlayer(client, playerId)).map(g => g.id)
        const {rows: games} = await client.query("SELECT id, status FROM games WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE", [ids])
        if (games.some(g => g.status === "in_progress")) throw httpError(409, "That player is in the game being played. Abandon that game first.")
        if (games.length > 0 && confirmGames !== games.length) {
            throw httpError(409, `Deleting this player deletes ${games.length} game${games.length === 1 ? "" : "s"}. Confirm with confirmGames=${games.length}.`)
        }
        for (const g of games) await removeGame(client, g.id)
        await client.query("DELETE FROM players WHERE id = $1", [playerId])
        return {deleted: true, playerId, gamesDeleted: games.length}
    })
}

/** Puts a game that is being played aside as abandoned (it can be resumed later). 409 for any other game. */
async function abandonGame(gameId) {
    await withTransaction(async client => {
        const {rows} = await client.query("SELECT status FROM games WHERE id = $1 FOR UPDATE", [gameId])
        if (rows.length === 0) throw httpError(404, "Game not found")
        if (rows[0].status !== "in_progress") throw httpError(409, "Only a game being played can be abandoned")
        await client.query("UPDATE games SET status = 'abandoned', updated_at = now() WHERE id = $1", [gameId])
    })
    return getGame(gameId)
}

/** Renames the player "Former player <id>" everywhere (the name in each of their games too), keeping every game and score. */
async function anonymisePlayer(playerId) {
    return withTransaction(async client => {
        const {rows} = await client.query("SELECT id, name FROM players WHERE id = $1 FOR UPDATE", [playerId])
        if (rows.length === 0) throw httpError(404, "Player not found")
        if (isAnonymised(rows[0].name)) throw httpError(409, "That player is already anonymised")
        const label = `Former player ${playerId}`
        try {
            await client.query("UPDATE players SET name = $2, name_key = $3, updated_at = now() WHERE id = $1", [playerId, label, nameKey(label)])
        } catch (err) {
            if (err.code === "23505") throw httpError(409, `A player is already called ${label}`)
            throw err
        }
        await client.query("UPDATE game_players SET name_as_entered = $2 WHERE player_id = $1", [playerId, label])
        const {rows: [{n}]} = await client.query("SELECT count(*)::int AS n FROM game_players WHERE player_id = $1", [playerId])
        return {id: playerId, name: label, gamesKept: n}
    })
}

// ---------------------------------------------------------------- editing

/** A finished game is whatever has every call and every tricks number in every round: derived from the rows, each time. */
async function settleStatus(client, gameId) {
    const {rows: [g]} = await client.query("SELECT status, player_count FROM games WHERE id = $1", [gameId])
    const {rows: [p]} = await client.query(`
        SELECT (SELECT count(*) FROM round_entries WHERE game_id = $1 AND calls IS NOT NULL AND tricks IS NOT NULL) AS done,
               (SELECT count(*) FROM rounds WHERE game_id = $1) AS rounds`, [gameId])
    const complete = Number(p.done) === Number(p.rounds) * g.player_count
    if (complete && g.status !== "finished") {
        await client.query("UPDATE games SET status = 'finished', finished_at = now(), updated_at = now() WHERE id = $1", [gameId])
    } else if (!complete && g.status === "finished") {
        // no longer finished; it can be resumed (the one game in progress is somebody else's to give up)
        await client.query("UPDATE games SET status = 'abandoned', finished_at = NULL, updated_at = now() WHERE id = $1", [gameId])
    } else {
        await client.query("UPDATE games SET updated_at = now() WHERE id = $1", [gameId])
    }
}

const isCount = (v, max) => Number.isInteger(v) && v >= 0 && v <= max

/**
 * Checks a whole round the way live play does: every number from 0 to the cards dealt, the calls not adding up to the
 * cards (once everybody has called) and the tricks adding up to exactly the cards (once everybody has them).
 */
function checkRound(cards, entries) {
    for (const e of entries) {
        if (e.calls !== null && !isCount(e.calls, cards)) throw httpError(400, `A call has to be a whole number between 0 and ${cards}.`)
        if (e.tricks !== null && !isCount(e.tricks, cards)) throw httpError(400, `Tricks have to be a whole number between 0 and ${cards}.`)
    }
    if (entries.every(e => e.calls !== null) && entries.reduce((s, e) => s + e.calls, 0) === cards) {
        throw httpError(400, `The calls add up to ${cards}, the number of cards. Somebody has to be wrong.`)
    }
    if (entries.every(e => e.tricks !== null)) {
        const total = entries.reduce((s, e) => s + e.tricks, 0)
        if (total !== cards) throw httpError(400, `The tricks add up to ${total}, but there ${cards === 1 ? "is 1 card" : `are ${cards} cards`}.`)
    }
}

/**
 * Replaces one round's calls and tricks in one write. entries: [{seat, calls, tricks}], one per seat (a number or null
 * for each). Refused as a whole, saving nothing, when it breaks a rule. Scores are worked out here from the numbers.
 */
async function saveRound(gameId, roundNo, entries) {
    await withTransaction(async client => {
        const {rows: games} = await client.query("SELECT player_count FROM games WHERE id = $1 FOR UPDATE", [gameId])
        if (games.length === 0) throw httpError(404, "Game not found")
        const seats = games[0].player_count
        const {rows: [round]} = await client.query("SELECT cards FROM rounds WHERE game_id = $1 AND round_no = $2", [gameId, roundNo])
        if (!round) throw httpError(404, "Round not found")
        const wanted = new Set(Array.from({length: seats}, (_, i) => i + 1))
        if (entries.length !== seats || !entries.every(e => wanted.delete(e.seat))) {
            throw httpError(400, `The round needs one entry for each of the ${seats} seats`)
        }
        checkRound(round.cards, entries)
        const {rows: [had]} = await client.query("SELECT count(*)::int AS n FROM round_entries WHERE game_id = $1 AND round_no = $2", [gameId, roundNo])
        const anyValue = entries.some(e => e.calls !== null || e.tricks !== null)
        if (anyValue && had.n === 0 && roundNo > 1) { // rounds fill in order: a new round needs the one before it started
            const {rows: [prev]} = await client.query("SELECT count(*)::int AS n FROM round_entries WHERE game_id = $1 AND round_no = $2", [gameId, roundNo - 1])
            if (prev.n === 0) throw httpError(400, "Not a valid round")
        }
        for (const e of entries) {
            if (e.calls === null && e.tricks === null) {
                await client.query("DELETE FROM round_entries WHERE game_id = $1 AND round_no = $2 AND seat = $3", [gameId, roundNo, e.seat])
                continue
            }
            await client.query(`
                INSERT INTO round_entries (game_id, round_no, seat, calls, tricks, score, calls_at, tricks_at)
                VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $4::int IS NOT NULL THEN now() END, CASE WHEN $5::int IS NOT NULL THEN now() END)
                ON CONFLICT (game_id, round_no, seat) DO UPDATE SET
                    calls = EXCLUDED.calls, tricks = EXCLUDED.tricks, score = EXCLUDED.score, updated_at = now(),
                    calls_at = CASE WHEN EXCLUDED.calls IS NULL THEN NULL WHEN round_entries.calls IS DISTINCT FROM EXCLUDED.calls THEN now() ELSE round_entries.calls_at END,
                    tricks_at = CASE WHEN EXCLUDED.tricks IS NULL THEN NULL WHEN round_entries.tricks IS DISTINCT FROM EXCLUDED.tricks THEN now() ELSE round_entries.tricks_at END`,
                [gameId, roundNo, e.seat, e.calls, e.tricks, entryScore(e.calls, e.tricks)])
        }
        await settleStatus(client, gameId)
    })
    return getGame(gameId)
}

/** Removes every call and tricks number of one round (any round). A finished game stops being finished. */
async function clearRound(gameId, roundNo) {
    await withTransaction(async client => {
        const {rows} = await client.query("SELECT id FROM games WHERE id = $1 FOR UPDATE", [gameId])
        if (rows.length === 0) throw httpError(404, "Game not found")
        const {rows: round} = await client.query("SELECT 1 FROM rounds WHERE game_id = $1 AND round_no = $2", [gameId, roundNo])
        if (round.length === 0) throw httpError(404, "Round not found")
        await client.query("DELETE FROM round_entries WHERE game_id = $1 AND round_no = $2", [gameId, roundNo])
        await settleStatus(client, gameId)
    })
    return getGame(gameId)
}

/** Points a seat of a game at another existing player (the name for this game follows), when that player is not already in it. */
async function setSeatPlayer(gameId, seat, playerId) {
    await withTransaction(async client => {
        const {rows: games} = await client.query("SELECT player_count FROM games WHERE id = $1 FOR UPDATE", [gameId])
        if (games.length === 0) throw httpError(404, "Game not found")
        if (seat > games[0].player_count) throw httpError(404, "Seat not found")
        const {rows: players} = await client.query("SELECT id, name FROM players WHERE id = $1", [playerId])
        if (players.length === 0) throw httpError(400, `Unknown player id ${playerId}`)
        const {rows: taken} = await client.query("SELECT seat FROM game_players WHERE game_id = $1 AND player_id = $2", [gameId, playerId])
        if (taken.length > 0 && taken[0].seat !== seat) throw httpError(409, "That player already sits in this game")
        await client.query("UPDATE game_players SET player_id = $3, name_as_entered = $4 WHERE game_id = $1 AND seat = $2",
            [gameId, seat, playerId, players[0].name])
    })
    return getGame(gameId)
}

module.exports = {
    getPlayerStats, listPlayerSummaries, deleteGame, abandonGame, gamesThatWouldGo, deletePlayer, anonymisePlayer,
    saveRound, clearRound, setSeatPlayer,
}
