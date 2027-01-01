// GET /career-games: every game the server holds, with all its rounds, in one read-only answer (the Statistics hub,
// the career pages and the medals all count from it). Same game shape as GET /games/:id. See db/SCHEMA.md.
const express = require("express")
const db = require("./db/connection")
const {asyncHandler} = require("./asyncHandler")

const router = express.Router()

/** All games in the order played (started first, then id), each as GET /games/:id gives it. Three queries, whatever the size. */
async function listCareerGames() {
    const [games, seats, rounds, entries] = await Promise.all([
        db.query("SELECT * FROM games ORDER BY started_at, id"),
        db.query(`SELECT gp.game_id, gp.seat, gp.player_id, gp.name_as_entered, p.name
                  FROM game_players gp JOIN players p ON p.id = gp.player_id ORDER BY gp.game_id, gp.seat`),
        db.query("SELECT game_id, round_no, cards, dealer_seat FROM rounds ORDER BY game_id, round_no"),
        db.query("SELECT * FROM round_entries ORDER BY game_id, round_no, seat"),
    ])
    const byGame = (rows) => {
        const map = new Map()
        for (const r of rows) (map.get(r.game_id) ?? map.set(r.game_id, []).get(r.game_id)).push(r)
        return map
    }
    const seatsOf = byGame(seats.rows), roundsOf = byGame(rounds.rows)
    const entryAt = new Map(entries.rows.map(e => [`${e.game_id}/${e.round_no}/${e.seat}`, e]))
    const totals = new Map()
    for (const e of entries.rows) totals.set(`${e.game_id}/${e.seat}`, (totals.get(`${e.game_id}/${e.seat}`) ?? 0) + (e.score ?? 0))
    return games.rows.map(g => {
        const gameSeats = seatsOf.get(g.id) ?? []
        return {
            id: g.id, status: g.status, startedAt: g.started_at, finishedAt: g.finished_at, updatedAt: g.updated_at,
            playerCount: g.player_count,
            players: gameSeats.map(s => ({seat: s.seat, playerId: s.player_id, name: s.name, nameInGame: s.name_as_entered,
                totalScore: totals.get(`${g.id}/${s.seat}`) ?? 0})),
            rounds: (roundsOf.get(g.id) ?? []).map(r => ({
                roundNo: r.round_no, cards: r.cards, dealerSeat: r.dealer_seat,
                entries: gameSeats.map(s => {
                    const e = entryAt.get(`${g.id}/${r.round_no}/${s.seat}`)
                    return e ? {seat: e.seat, calls: e.calls, tricks: e.tricks, score: e.score, callsAt: e.calls_at, tricksAt: e.tricks_at}
                        : {seat: s.seat, calls: null, tricks: null, score: null, callsAt: null, tricksAt: null}
                }),
            })),
        }
    })
}

router.get("/career-games", asyncHandler(async (req, res) => res.status(200).send(await listCareerGames())))

module.exports = router
