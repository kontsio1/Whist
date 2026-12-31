const format = require("pg-format")
const db = require("./db/connection")
const {
    MIN_PLAYERS, MAX_PLAYERS, httpError, nameKey, cleanName, validName, entryScore, planRounds,
} = require("./rules")
const {ConfusionMatrixFromData} = require("./Statistics/ConfusionMatrix")

// Held while a game is being created, so two simultaneous "new game" requests cannot both abandon and both insert.
const NEW_GAME_LOCK = 7314002

/** Runs fn(client) in one transaction: everything it wrote is kept, or (when it throws) nothing is. */
async function withTransaction(fn) {
    const client = await db.connect()
    try {
        await client.query("BEGIN")
        const result = await fn(client)
        await client.query("COMMIT")
        return result
    } catch (err) {
        await client.query("ROLLBACK").catch(() => {})
        throw err
    } finally {
        client.release()
    }
}

// ---------------------------------------------------------------- players

const playerOut = row => ({id: row.id, name: row.name, createdAt: row.created_at, updatedAt: row.updated_at,
    ...(row.games_played !== undefined ? {gamesPlayed: row.games_played} : {})})

async function listPlayers() {
    const {rows} = await db.query(`
        SELECT p.*, (SELECT count(*)::int FROM game_players gp WHERE gp.player_id = p.id) AS games_played
        FROM players p ORDER BY p.name_key, p.id`)
    return rows.map(playerOut)
}

async function getPlayer(id) {
    const {rows} = await db.query(`
        SELECT p.*, (SELECT count(*)::int FROM game_players gp WHERE gp.player_id = p.id) AS games_played
        FROM players p WHERE p.id = $1`, [id])
    if (rows.length === 0) throw httpError(404, "Player not found")
    return playerOut(rows[0])
}

/** The player with this name (any case, extra spaces), created when new. Returns {player, created}. */
async function findOrCreatePlayer(q, name) {
    validName(name)
    const inserted = await q.query(
        "INSERT INTO players (name, name_key) VALUES ($1, $2) ON CONFLICT (name_key) DO NOTHING RETURNING *",
        [cleanName(name), nameKey(name)])
    if (inserted.rows.length > 0) return {player: inserted.rows[0], created: true}
    const existing = await q.query("SELECT * FROM players WHERE name_key = $1", [nameKey(name)])
    return {player: existing.rows[0], created: false}
}

async function createPlayer(name) {
    const {player, created} = await findOrCreatePlayer(db, name)
    return {player: await getPlayer(player.id), created} // with gamesPlayed, like GET
}

async function renamePlayer(id, name) {
    validName(name)
    try {
        const {rows} = await db.query(
            "UPDATE players SET name = $2, name_key = $3, updated_at = now() WHERE id = $1 RETURNING *",
            [id, cleanName(name), nameKey(name)])
        if (rows.length === 0) throw httpError(404, "Player not found")
        return await getPlayer(id)
    } catch (err) {
        if (err.code === "23505") throw httpError(409, "Another player already uses that name")
        throw err
    }
}

// ---------------------------------------------------------------- games

/**
 * Creates a game: resolves the players (existing id, or a name that is re-used when known), abandons any game still
 * in progress, then saves the game, its seats and all its rounds. players: [{id} | {name}] in seat order.
 */
async function createGame(players, firstToDeal = 1) {
    if (!Array.isArray(players) || players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
        throw httpError(400, `A game needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players`)
    }
    if (!Number.isInteger(firstToDeal) || firstToDeal < 1 || firstToDeal > players.length) {
        throw httpError(400, "Not a valid first dealer")
    }
    for (const p of players) if (p.name !== undefined) validName(p.name)
    return withTransaction(async client => {
        await client.query("SELECT pg_advisory_xact_lock($1)", [NEW_GAME_LOCK])
        const seats = []
        for (const p of players) {
            if (p.name !== undefined) {
                const {player} = await findOrCreatePlayer(client, p.name)
                seats.push({playerId: player.id, nameAsEntered: p.nameAsEntered ?? p.name})
            } else {
                const {rows} = await client.query("SELECT id, name FROM players WHERE id = $1", [p.id])
                if (rows.length === 0) throw httpError(400, `Unknown player id ${p.id}`)
                seats.push({playerId: rows[0].id, nameAsEntered: rows[0].name})
            }
        }
        if (new Set(seats.map(s => s.playerId)).size !== seats.length) {
            throw httpError(400, "The same player cannot sit twice in one game")
        }
        await client.query("UPDATE games SET status = 'abandoned', updated_at = now() WHERE status = 'in_progress'")
        const {rows: [game]} = await client.query("INSERT INTO games (player_count) VALUES ($1) RETURNING id", [seats.length])
        await client.query(format("INSERT INTO game_players (game_id, seat, player_id, name_as_entered) VALUES %L",
            seats.map((s, i) => [game.id, i + 1, s.playerId, s.nameAsEntered])))
        await insertRounds(client, game.id, seats.length, firstToDeal)
        return game.id
    })
}

async function insertRounds(q, gameId, playerCount, firstToDeal) {
    await q.query(format("INSERT INTO rounds (game_id, round_no, cards, dealer_seat) VALUES %L",
        planRounds(playerCount, firstToDeal).map(r => [gameId, r.roundNo, r.cards, r.dealerSeat])))
}

/** The game the existing endpoints work on: the latest one in progress, otherwise the latest game (a finished one, so its results stay visible). */
async function currentGameId(q = db) {
    const {rows} = await q.query("SELECT id FROM games ORDER BY (status = 'in_progress') DESC, id DESC LIMIT 1")
    return rows.length > 0 ? rows[0].id : null
}

async function gameExists(q, id) {
    const {rows} = await q.query("SELECT id FROM games WHERE id = $1", [id])
    if (rows.length === 0) throw httpError(404, "Game not found")
}

async function seatsOf(q, gameId) {
    const {rows} = await q.query(`
        SELECT gp.seat, gp.player_id, gp.name_as_entered, p.name
        FROM game_players gp JOIN players p ON p.id = gp.player_id
        WHERE gp.game_id = $1 ORDER BY gp.seat`, [gameId])
    return rows
}

/**
 * Writes one call or one trick count (kind: "calls" | "tricks") and re-works that player's score, all in one
 * transaction holding the game's row lock, so simultaneous writes queue up in the database and the finished check
 * sees every write. Marks the game finished when every player has both in every round.
 * Rounds fill in order: a round can be written when the previous one has any value of this kind (or it is round 1),
 * and any earlier round can be corrected.
 */
async function writeEntry(gameId, kind, {roundNo, seat, value}) {
    return withTransaction(async client => {
        const {rows: games} = await client.query("SELECT id, status, player_count FROM games WHERE id = $1 FOR UPDATE", [gameId])
        if (games.length === 0) throw httpError(404, "Game not found")
        const game = games[0]
        if (seat > game.player_count) throw httpError(400, "Not a valid player key")
        const {rows: rounds} = await client.query("SELECT 1 FROM rounds WHERE game_id = $1 AND round_no = $2", [gameId, roundNo])
        if (rounds.length === 0) throw httpError(400, "Not a valid round")
        const {rows: last} = await client.query(
            `SELECT COALESCE(max(round_no), 0) AS last FROM round_entries WHERE game_id = $1 AND ${kind} IS NOT NULL`, [gameId])
        if (roundNo > last[0].last + 1) throw httpError(400, "Not a valid round")

        const {rows: existing} = await client.query(
            "SELECT calls, tricks FROM round_entries WHERE game_id = $1 AND round_no = $2 AND seat = $3", [gameId, roundNo, seat])
        const calls = kind === "calls" ? value : existing[0]?.calls ?? null
        const tricks = kind === "tricks" ? value : existing[0]?.tricks ?? null
        const {rows: [entry]} = await client.query(`
            INSERT INTO round_entries (game_id, round_no, seat, calls, tricks, score, calls_at, tricks_at)
            VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $7::text = 'calls' THEN now() END, CASE WHEN $7::text = 'tricks' THEN now() END)
            ON CONFLICT (game_id, round_no, seat) DO UPDATE SET
                calls = EXCLUDED.calls, tricks = EXCLUDED.tricks, score = EXCLUDED.score, updated_at = now(),
                calls_at = CASE WHEN $7::text = 'calls' THEN now() ELSE round_entries.calls_at END,
                tricks_at = CASE WHEN $7::text = 'tricks' THEN now() ELSE round_entries.tricks_at END
            RETURNING *`,
            [gameId, roundNo, seat, calls, tricks, entryScore(calls, tricks), kind])

        const {rows: [progress]} = await client.query(`
            SELECT (SELECT count(*) FROM round_entries WHERE game_id = $1 AND calls IS NOT NULL AND tricks IS NOT NULL) AS done,
                   (SELECT count(*) FROM rounds WHERE game_id = $1) AS rounds`, [gameId])
        let status = game.status
        if (status !== "finished" && Number(progress.done) === Number(progress.rounds) * game.player_count) {
            await client.query("UPDATE games SET status = 'finished', finished_at = now(), updated_at = now() WHERE id = $1", [gameId])
            status = "finished"
        } else {
            await client.query("UPDATE games SET updated_at = now() WHERE id = $1", [gameId])
        }
        return {gameId, roundNo, seat, calls: entry.calls, tricks: entry.tricks, score: entry.score, gameStatus: status}
    })
}

/** Replaces who deals first for a game (the dealer of every round moves on from there); cards are unchanged. */
async function setFirstDealer(gameId, firstToDeal) {
    return withTransaction(async client => {
        const {rows} = await client.query("SELECT player_count FROM games WHERE id = $1 FOR UPDATE", [gameId])
        if (rows.length === 0) throw httpError(404, "Game not found")
        if (!Number.isInteger(firstToDeal) || firstToDeal < 1 || firstToDeal > rows[0].player_count) {
            throw httpError(400, "Not a valid first dealer")
        }
        const plan = planRounds(rows[0].player_count, firstToDeal)
        await client.query(
            "UPDATE rounds r SET dealer_seat = v.dealer_seat, updated_at = now() FROM (SELECT unnest($2::int[]) AS round_no, unnest($3::int[]) AS dealer_seat) v WHERE r.game_id = $1 AND r.round_no = v.round_no",
            [gameId, plan.map(r => r.roundNo), plan.map(r => r.dealerSeat)])
    })
}

// ---------------------------------------------------------------- reading a whole game

const entryOut = e => ({seat: e.seat, calls: e.calls, tricks: e.tricks, score: e.score, callsAt: e.calls_at, tricksAt: e.tricks_at})

/** Everything about one game: seats, rounds with cards, dealer and each player's call, tricks and score. */
async function getGame(gameId) {
    const {rows: games} = await db.query("SELECT * FROM games WHERE id = $1", [gameId])
    if (games.length === 0) throw httpError(404, "Game not found")
    const g = games[0]
    const [seats, rounds, entries] = await Promise.all([
        seatsOf(db, gameId),
        db.query("SELECT * FROM rounds WHERE game_id = $1 ORDER BY round_no", [gameId]),
        db.query("SELECT * FROM round_entries WHERE game_id = $1 ORDER BY round_no, seat", [gameId]),
    ])
    const bySlot = new Map(entries.rows.map(e => [`${e.round_no}/${e.seat}`, e]))
    const totals = totalsFrom(entries.rows)
    return {
        id: g.id, status: g.status, startedAt: g.started_at, finishedAt: g.finished_at, updatedAt: g.updated_at,
        playerCount: g.player_count,
        players: seats.map(s => ({seat: s.seat, playerId: s.player_id, name: s.name, nameInGame: s.name_as_entered,
            totalScore: totals.get(s.seat) ?? 0})),
        rounds: rounds.rows.map(r => ({
            roundNo: r.round_no, cards: r.cards, dealerSeat: r.dealer_seat,
            entries: seats.map(s => {
                const e = bySlot.get(`${r.round_no}/${s.seat}`)
                return e ? entryOut(e) : {seat: s.seat, calls: null, tricks: null, score: null, callsAt: null, tricksAt: null}
            }),
        })),
    }
}

function totalsFrom(entryRows) {
    const totals = new Map()
    for (const e of entryRows) totals.set(e.seat, (totals.get(e.seat) ?? 0) + (e.score ?? 0))
    return totals
}

/** One page of games, newest first, as short summaries (no rounds). playerId limits it to that player's games. */
async function listGames({limit, offset, playerId, status}) {
    const where = []
    const params = []
    if (playerId !== undefined) { params.push(playerId); where.push(`g.id IN (SELECT game_id FROM game_players WHERE player_id = $${params.length})`) }
    if (status !== undefined) { params.push(status); where.push(`g.status = $${params.length}`) }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : ""
    const {rows: [{count}]} = await db.query(`SELECT count(*)::int AS count FROM games g ${clause}`, params)
    const {rows: games} = await db.query(
        `SELECT g.* FROM games g ${clause} ORDER BY g.id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset])
    const ids = games.map(g => g.id)
    const [seats, sums, complete, roundCounts] = ids.length === 0 ? [{rows: []}, {rows: []}, {rows: []}, {rows: []}] : await Promise.all([
        db.query(`SELECT gp.game_id, gp.seat, gp.player_id, p.name FROM game_players gp JOIN players p ON p.id = gp.player_id
                  WHERE gp.game_id = ANY($1::int[]) ORDER BY gp.game_id, gp.seat`, [ids]),
        db.query(`SELECT game_id, seat, COALESCE(SUM(score), 0)::int AS total FROM round_entries
                  WHERE game_id = ANY($1::int[]) GROUP BY game_id, seat`, [ids]),
        db.query(`SELECT g.id AS game_id, count(*)::int AS n
                  FROM games g JOIN (SELECT game_id, round_no, count(*) FILTER (WHERE calls IS NOT NULL AND tricks IS NOT NULL) AS done
                                     FROM round_entries WHERE game_id = ANY($1::int[]) GROUP BY game_id, round_no) r
                       ON r.game_id = g.id AND r.done = g.player_count
                  GROUP BY g.id`, [ids]),
        db.query("SELECT game_id, count(*)::int AS n FROM rounds WHERE game_id = ANY($1::int[]) GROUP BY game_id", [ids]),
    ])
    const total = new Map(sums.rows.map(r => [`${r.game_id}/${r.seat}`, r.total]))
    const played = new Map(complete.rows.map(r => [r.game_id, r.n]))
    const roundTotals = new Map(roundCounts.rows.map(r => [r.game_id, r.n]))
    return {
        total: count, limit, offset,
        games: games.map(g => ({
            id: g.id, status: g.status, startedAt: g.started_at, finishedAt: g.finished_at, playerCount: g.player_count,
            roundsPlayed: played.get(g.id) ?? 0, totalRounds: roundTotals.get(g.id) ?? 0,
            players: seats.rows.filter(s => s.game_id === g.id).map(s => ({
                seat: s.seat, playerId: s.player_id, name: s.name, totalScore: total.get(`${g.id}/${s.seat}`) ?? 0,
            })),
        })),
    }
}

// ---------------------------------------------------------------- statistics, computed from the raw data when asked

/** Per-player numbers of one game from its rounds (see getGame). Only rounds with both a call and the tricks count. */
function playerStatsFrom(game, seat) {
    const player = game.players.find(p => p.seat === seat)
    const played = game.rounds
        .map(r => ({roundNo: r.roundNo, e: r.entries.find(e => e.seat === seat)}))
        .filter(({e}) => e.calls !== null && e.tricks !== null)
    const exact = played.filter(({e}) => e.calls === e.tricks).length
    let confusion = null
    if (played.length > 0) confusion = ConfusionMatrixFromData(played.map(({e}) => e.calls), played.map(({e}) => e.tricks))
    return {
        gameId: game.id, seat, playerId: player.playerId, name: player.name,
        roundsPlayed: played.length,
        totalScore: player.totalScore,
        exactCalls: exact,
        overCalls: played.filter(({e}) => e.calls > e.tricks).length,
        underCalls: played.filter(({e}) => e.calls < e.tricks).length,
        totalCalled: played.reduce((sum, {e}) => sum + e.calls, 0),
        totalTricks: played.reduce((sum, {e}) => sum + e.tricks, 0),
        confusion,
    }
}

async function getGameStats(gameId) {
    const game = await getGame(gameId)
    return {gameId, status: game.status, players: game.players.map(p => playerStatsFrom(game, p.seat))}
}

async function getPlayerGameStats(gameId, playerId) {
    const game = await getGame(gameId)
    const seat = game.players.find(p => p.playerId === playerId)
    if (!seat) throw httpError(404, "That player is not in this game")
    return playerStatsFrom(game, seat.seat)
}

module.exports = {
    withTransaction, listPlayers, getPlayer, createPlayer, renamePlayer, findOrCreatePlayer,
    createGame, currentGameId, gameExists, seatsOf, writeEntry, setFirstDealer,
    getGame, listGames, getGameStats, getPlayerGameStats,
}
