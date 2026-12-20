const format = require('pg-format');
const {createSerialQueue} = require("./queue");

// 2 points per trick, +10 when the call was exactly right; null while the call or the tricks are missing.
function calculateRowScores(roundno, callsRow, tricksRow) {
    const scoresRow = {roundno}
    for (const player in callsRow) {
        if (player !== "roundno"){
            scoresRow[player] = tricksRow[player]*2
            if (callsRow[player] === null || tricksRow[player] === null) {
                scoresRow[player] = null
            }
            else if (callsRow[player] == tricksRow[player]) {
                scoresRow[player] += 10
            }
        }
    }
    return scoresRow
}

/** One score row per round that has both a calls row and a tricks row. */
function buildScoreRows(calls, tricks) {
    const callsByRound = new Map(calls.map(row => [row.roundno, row]))
    return tricks
        .filter(tricksRow => callsByRound.has(tricksRow.roundno))
        .map(tricksRow => calculateRowScores(tricksRow.roundno, callsByRound.get(tricksRow.roundno), tricksRow))
}

/** Inserts the round's scores or, when the round already has a row, overwrites it (safe to run twice). */
function scoreUpsert(columns) {
    const idents = columns.map(c => format('%I', c))
    return `INSERT INTO roundsscores (roundno, ${idents.join(', ')})
            VALUES (${['$1', ...columns.map((_, i) => `$${i + 2}`)].join(', ')})
            ON CONFLICT (roundno) DO UPDATE SET ${idents.map(c => `${c} = EXCLUDED.${c}`).join(', ')}`
}

/**
 * Returns updateScores(): recalculates roundsscores from roundsCalls and roundsTricks. Runs are queued one at a time
 * (two overlapping runs used to insert the same round twice, and the duplicate-key error escaped as an unhandled
 * rejection), every query is awaited, and a failure rejects the caller, who passes it to the error middleware.
 */
function createScoreUpdater(db) {
    const enqueue = createSerialQueue()

    async function recalculate() {
        console.log("Updating scores")
        const tricks = (await db.query('SELECT * FROM roundsTricks ORDER BY roundno ASC')).rows
        const calls = (await db.query('SELECT * FROM roundsCalls ORDER BY roundno ASC')).rows
        const scores = buildScoreRows(calls, tricks)
        console.log("New scores:", scores)
        for (const {roundno, ...players} of scores) {
            const columns = Object.keys(players)
            if (columns.length > 0) {
                await db.query(scoreUpsert(columns), [roundno, ...columns.map(c => players[c])])
            }
        }
    }

    return () => enqueue(recalculate)
}

module.exports = {calculateRowScores, buildScoreRows, scoreUpsert, createScoreUpdater}
