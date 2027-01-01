const express = require('express')
const cors = require('cors')
const bodyParser = require('body-parser');
const games = require("./gameHandler");
const {handleWrongPath, handleCustomErrors, handleBadRequestBody, finalHandleErrors} = require("./errorHandlers");
const db = require("./db/connection");
const {migrate} = require("./db/migrate");

// Last resort: a promise nobody handled must never take the whole game server down. Routes pass their errors to the
// error middleware (see asyncHandler); this only logs whatever slips through.
process.on('unhandledRejection', (reason) => {
    console.error('Unhandled promise rejection (the server keeps running):', reason)
})

const app = express()

const { port = 8080 } = process.env;

app.use(cors())
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

app.get('/', (req, res) => {
    res.send('Hello World!')
})

// Players and games (history, editing by id, statistics)
app.get('/players', games.getPlayers)
app.post('/players', games.postPlayer)
app.get('/players/:id', games.getPlayer)
app.patch('/players/:id', games.patchPlayer)
app.get('/players/:id/games', games.getPlayerGames)

app.get('/games', games.getGames)
app.post('/games', games.postGame)
app.get('/games/:id', games.getGame)
app.post('/games/:id/call', games.postGameCall)
app.post('/games/:id/trick', games.postGameTrick)
app.use(require('./resumeRoutes')) // POST /games/:id/resume
app.get('/games/:id/stats', games.getGameStats)
app.get('/games/:id/players/:playerId/stats', games.getPlayerGameStats)

// Player pages, deleting, anonymising and editing a round (own file)
app.use(require('./historyRoutes'))

// Every game with all its rounds, read-only, for the Statistics hub (own file)
app.use(require('./careerRoutes'))

app.use(handleWrongPath)

app.use(handleBadRequestBody)
app.use(handleCustomErrors)
app.use(finalHandleErrors)

/** Brings the database schema up to date (waiting for the database to be reachable), then starts listening. */
async function start() {
    for (let attempt = 1; ; attempt++) {
        try {
            const applied = await migrate(db)
            console.log(applied.length ? `Migrations applied: ${applied.join(", ")}` : "Database schema is up to date")
            break
        } catch (err) {
            console.error(`Database not ready (attempt ${attempt}):`, err.message)
            if (attempt >= 15) throw err
            await new Promise(resolve => setTimeout(resolve, 2000))
        }
    }
    return app.listen(port, () => {
        console.log("App.js executing:")
        console.log(`Whist server listening on port ${port}`)
    })
}

if (require.main === module) {
    start().catch(err => {
        console.error("Could not start the server:", err.message)
        process.exit(1)
    })
}

module.exports = {app, start}
