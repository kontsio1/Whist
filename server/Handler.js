const {getUsersRepo, getRoundScoresRepo, getRoundCallsRepo, updateScores, postUsersRepo, postRoundCallRepo, postRoundTrickRepo,
    getRoundTricksRepo,
    getGameDealersRepo,
    postFirstDealerRepo,
    getEndOfGameStatistics
} = require("./Repo");
const {asyncHandler} = require("./asyncHandler");
const getUsers = (req, res, next) => {
    getUsersRepo().then((users)=> {
        console.log('Api: getUsers')
        res.status(200).send(users)
    }).catch((err)=>{
        next(err)
    })
}
const getRoundScores = (req, res, next) => {
    console.log("Api: getRoundScores")
    getRoundScoresRepo().then((data)=> {
        res.status(200).send(data)
    }).catch((err)=>{
        next(err)
    })
}
const getRoundCalls = (req, res, next) => {
    console.log("Api: getRoundCalls")
    getRoundCallsRepo().then((data)=> {
        res.status(200).send(data)
    }).catch((err)=>{
        console.log(err)
        next(err)
    })
}
const postRoundCall = asyncHandler(async (req, res) => {
    const msg = await postRoundCallRepo(req.body)
    await updateScores()
    res.status(200).send(msg)
})
const postRoundTrick = asyncHandler(async (req, res) => {
    console.log("Api: postRoundTricks")
    const msg = await postRoundTrickRepo(req.body)
    await updateScores()
    res.status(200).send(msg)
})
const getRoundTricks = (req, res, next) => {
    console.log("Api: getRoundTricks")
    getRoundTricksRepo().then((data)=>{
        res.status(200).send(data)
    }).catch((err)=>{
        next(err)
    })
}
const postUsers = (req, res, next) => {
    console.log("Api: postUsers")
    if (req.body){
        postUsersRepo(req.body).then((data)=>{
            res.status(200).send(data)
        }).catch((err)=>{
            next(err)
        })
    }
}

const getGameDealers = (req, res, next) => {
    console.log("Api: getRoundTricks")
    getGameDealersRepo().then((data)=>{
        res.status(200).send(data)
    }).catch((err)=>{
        next(err)
    })
}

const postFirstToDeal = (req, res, next) => {
    console.log("Api: Posting First Dealer")
    postFirstDealerRepo(req.body).then((data)=>{
        res.status(200).send(data)
    }).catch((err)=>{
        next(err)
    })
}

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