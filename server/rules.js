// Pure game rules and input checks (no database), so they can be tested on their own.

const MIN_PLAYERS = 1
const MAX_PLAYERS = 6
const MAX_NAME_LENGTH = 80
const MAX_ID = 2147483647 // largest Postgres INT
const MAX_VALUE = 1000 // largest call or trick count accepted (a hand has at most 52 cards; keeps score = 2 * tricks + 10 far from INT overflow)

const httpError = (status, msg) => ({status, msg})

/** The unique key of a name: case, surrounding spaces and repeated spaces do not matter ("Ann" = " ann  "). */
function nameKey(name) {
    return String(name).normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase()
}

/** The display spelling of a name: trimmed, repeated spaces collapsed, case kept. */
function cleanName(name) {
    return String(name).normalize("NFC").trim().replace(/\s+/g, " ")
}

/** A usable player name or a 400. */
function validName(name) {
    if (typeof name !== "string" || cleanName(name).length === 0) {
        throw httpError(400, "A player needs a name")
    }
    if (cleanName(name).length > MAX_NAME_LENGTH) {
        throw httpError(400, `A player name can be at most ${MAX_NAME_LENGTH} characters`)
    }
    return name
}

/** A positive integer id from a URL or query string, or a 400. */
function parseId(value, what = "id") {
    if (typeof value !== "string" && typeof value !== "number") throw httpError(400, `Not a valid ${what}`)
    const text = String(value).trim()
    if (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > MAX_ID) throw httpError(400, `Not a valid ${what}`)
    return Number(text)
}

/** Digits in a string are accepted as a number (urlencoded bodies send strings). Anything else is returned as it is. */
const toInteger = v => (typeof v === "string" && /^\d+$/.test(v.trim())) ? Number(v) : v

/**
 * Reads {roundNo, player3: 2} (the body the existing /call and /trick endpoints take): returns {roundNo, seat, value}
 * or throws a 400. Exactly one playerN key (N 1..6) must be present.
 */
function parseEntryBody(body) {
    if (body === null || typeof body !== "object" || Array.isArray(body)) throw httpError(400, "Not a valid player key")
    const seatKeys = Object.keys(body).filter(key => /^player[1-6]$/.test(key))
    if (seatKeys.length !== 1) throw httpError(400, "Not a valid player key")
    const roundNo = toInteger(body.roundNo)
    const value = toInteger(body[seatKeys[0]])
    if (!Number.isInteger(roundNo) || roundNo < 1 || roundNo > MAX_ID) throw httpError(400, "Not a valid round")
    if (!Number.isInteger(value) || value < 0 || value > MAX_VALUE) throw httpError(400, "Not a valid value")
    return {roundNo, seat: Number(seatKeys[0].slice("player".length)), value}
}

/** 2 points per trick, +10 for an exact call, null while the call or the tricks are missing. */
function entryScore(calls, tricks) {
    if (calls === null || calls === undefined || tricks === null || tricks === undefined) return null
    return tricks * 2 + (calls === tricks ? 10 : 0)
}

/**
 * The rounds of a game: [{roundNo, cards, dealerSeat}]. Cards go up from 1 to half the deal count and back down,
 * and the dealer moves one seat each round, starting at firstToDeal. (Same plan the old dealer table had.)
 */
function planRounds(playerCount, firstToDeal = 1) {
    const total = Math.floor(2 * 52 / playerCount)
    const rounds = []
    for (let i = 1; i < total; i++) { // the last (0 card) round is dropped, as before
        rounds.push({
            roundNo: i,
            cards: i <= Math.floor(total / 2) ? i : total - i,
            dealerSeat: (firstToDeal - 1 + i - 1) % playerCount + 1,
        })
    }
    return rounds
}

module.exports = {
    MIN_PLAYERS, MAX_PLAYERS, MAX_ID, MAX_VALUE, httpError, nameKey, cleanName, validName, parseId, parseEntryBody, entryScore,
    planRounds, toInteger,
}
