const format = require('pg-format')
const {createSerialQueue} = require('./queue')

const PLAYER_COLUMNS = ['player1', 'player2', 'player3', 'player4', 'player5', 'player6']
const badRequest = msg => ({status: 400, msg})
// Numbers, or strings of digits (urlencoded bodies and older scripts send "3"); anything else is rejected.
const toInteger = v => (typeof v === 'string' && /^\d+$/.test(v.trim())) ? Number(v) : v

// Writes one player's call or trick. Writes are queued (one at a time) so two requests for a new round cannot
// both decide "insert a new row"; the query is parameterised and an upsert on roundno.
//   table: "roundsCalls" | "roundsTricks"
function createCellWriter(db, table) {
    const enqueue = createSerialQueue()

    return function writeCell(playerObj) {
        const playerNumber = Object.keys(playerObj || {})[1]
        if (!PLAYER_COLUMNS.includes(playerNumber)) {
            return Promise.reject(badRequest("Not a valid player key"))
        }
        const value = toInteger(playerObj[playerNumber])
        const roundNo = toInteger(playerObj.roundNo)
        if (!Number.isInteger(roundNo) || roundNo < 1) {
            return Promise.reject(badRequest("Not a valid round"))
        }
        if (!Number.isInteger(value) || value < 0) {
            return Promise.reject(badRequest("Not a valid value"))
        }

        return enqueue(async () => {
            const {rows} = await db.query(format('SELECT roundno FROM %I ORDER BY roundno DESC LIMIT 1', table.toLowerCase()))
            const lastRound = rows.length !== 0 ? rows[0].roundno : 0
            if (roundNo > lastRound + 1) {
                return Promise.reject(badRequest("Not a valid round"))
            }
            await db.query(
                format('INSERT INTO %I (roundno, %I) VALUES ($1, $2) ON CONFLICT (roundno) DO UPDATE SET %I = EXCLUDED.%I',
                    table.toLowerCase(), playerNumber, playerNumber, playerNumber),
                [roundNo, value])
        })
    }
}

module.exports = {createCellWriter, PLAYER_COLUMNS}
