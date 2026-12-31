const {getUsersRepo, getRoundScoresRepo, getRoundCallsRepo, postUsersRepo, postRoundCallRepo, postRoundTrickRepo,
    getRoundTricksRepo,
    getGameDealersRepo,
    postFirstDealerRepo,
    getEndOfGameStatistics
} = require("./Repo");
const {asyncHandler} = require("./asyncHandler");

// Every handler is wrapped so a failure (including a rejected promise) reaches the error middleware instead of
// escaping as an unhandled rejection.
const getUsers = asyncHandler(async (req, res) => {
    console.log('Api: getUsers')
    res.status(200).send(await getUsersRepo())
})
const getRoundScores = asyncHandler(async (req, res) => {
    console.log("Api: getRoundScores")
    res.status(200).send(await getRoundScoresRepo())
})
const getRoundCalls = asyncHandler(async (req, res) => {
    console.log("Api: getRoundCalls")
    res.status(200).send(await getRoundCallsRepo())
})
const postRoundCall = asyncHandler(async (req, res) => {
    await postRoundCallRepo(req.body)
    res.status(200).send()
})
const postRoundTrick = asyncHandler(async (req, res) => {
    console.log("Api: postRoundTricks")
    await postRoundTrickRepo(req.body)
    res.status(200).send()
})
const getRoundTricks = asyncHandler(async (req, res) => {
    console.log("Api: getRoundTricks")
    res.status(200).send(await getRoundTricksRepo())
})
const postUsers = asyncHandler(async (req, res) => {
    console.log("Api: postUsers")
    res.status(200).send(await postUsersRepo(req.body))
})
const getGameDealers = asyncHandler(async (req, res) => {
    console.log("Api: getGameDealers")
    res.status(200).send(await getGameDealersRepo())
})
const postFirstToDeal = asyncHandler(async (req, res) => {
    console.log("Api: Posting First Dealer")
    res.status(200).send(await postFirstDealerRepo(req.body))
})
const getEndOfGameInfo = asyncHandler(async (req, res) => {
    console.log(`Api: Checking if ${req.params.player} is a valid player`)
    const activeUsers = await getUsersRepo()
    const playerNo = activeUsers.findIndex(u=> u.username === req.params.player)
    if(playerNo >= 0){
        console.log(`Api: Getting stats for ${req.params.player}`)
        res.status(200).send(await getEndOfGameStatistics(`player${playerNo+1}`))
    } else {
        console.log("Api: Error finding player stats")
        res.status(400).send("Not a valid player")
    }
})

module.exports = { getUsers, getRoundScores, getRoundCalls, postUsers, postRoundCall, postRoundTrick, getRoundTricks, getGameDealers, postFirstToDeal, getEndOfGameInfo }
