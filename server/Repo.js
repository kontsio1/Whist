const db = require('./db/connection');
const format = require('pg-format');
const seed = require("./db/seed");
const {
    createDealerTable,
    getLastRound
} = require("./extensionMethods");
const {createScoreUpdater} = require("./scores");
const {createCellWriter} = require("./cells");
const {ConfusionMatrixForPlayer} = require("./Statistics/ConfusionMatrix");

async function getUsersRepo() {
    const users = await db.query("SELECT * FROM users")
    if(users.rows.length === 0){
        return Promise.reject({status: 404, msg: "Users table not Found"})
    }
    console.log("Users", users.rows)
    return users.rows;
}

async function getRoundScoresRepo() {
    const scores = await db.query("SELECT * FROM roundsscores ORDER BY roundno ASC")
    console.log("Scores", scores.rows)
    return scores.rows;
}

async function getRoundCallsRepo() {
    const calls = await db.query("SELECT * FROM roundsCalls ORDER BY roundno ASC")
    console.log("Calls", calls.rows)
    return calls.rows;
}

async function getRoundTricksRepo() {
    const tricks = await db.query("SELECT * FROM roundsTricks")
    console.log("Tricks", tricks.rows)
    return tricks.rows
}

const writeCall = createCellWriter(db, "roundsCalls")
const writeTrick = createCellWriter(db, "roundsTricks")

async function postRoundCallRepo(playerObj) {
    console.log("postRoundCallRepo:", playerObj, "-playerObj")
    await writeCall(playerObj)
}

async function postRoundTrickRepo(playerObj) {
    console.log("postRoundTrickRepo:", playerObj, "-playerObj")
    await writeTrick(playerObj)
}

const updateScores = createScoreUpdater(db)

async function postUsersRepo(users) {
    let playersArr = users.map((user) => user.username)
    if (playersArr.length !== 0) {
        console.log("Adding users")
        try {
            await seed(playersArr.length, 1)
            await db.query(format("INSERT INTO users (Username) VALUES %L RETURNING *;",
                playersArr.map((playerName) => [
                    playerName,
                ])
            ))
        } catch (e) {
            console.log(e)
            return Promise.reject({status:500,msg:"Users table not created"})
        }
    }
    console.log("Updating table structure")
    return playersArr
}

async function getGameDealersRepo() {
    const gameDealers = await db.query("SELECT * FROM dealer")
    if(gameDealers.rows.length === 0){
        return Promise.reject({status:404, msg:"Dealer table not found"})
    }
    return gameDealers.rows
}

async function postFirstDealerRepo({firstToDeal}) {
    try {
        await db.query(`DROP TABLE IF EXISTS dealer;`);
        console.log("Dropping existing dealer table")
        const numPlayers = await getUsersRepo()
        await createDealerTable(numPlayers.length, firstToDeal)
    } catch (e) {
        console.log('Error occured while posting first dealer:', e)
        return Promise.reject({status:500,msg:"Dealer table not created"})
    }
    return "Dealer Updated"
}

async function getEndOfGameStatistics(player) {
    try {
        return await ConfusionMatrixForPlayer(player)
    } catch (e) {
        console.log(`Failed to evaluate confusion matrix for player:${player}`, e)
        return Promise.reject({status: 500, msg: "User stats could not be evaluated"})
    }
}

module.exports = {
    getUsersRepo,
    getRoundScoresRepo,
    getRoundCallsRepo,
    updateScores,
    postUsersRepo,
    postRoundCallRepo,
    postRoundTrickRepo,
    getRoundTricksRepo,
    getGameDealersRepo,
    postFirstDealerRepo,
    getLastRound,
    getEndOfGameStatistics
}