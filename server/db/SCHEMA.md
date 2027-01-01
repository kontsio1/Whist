# Database schema and API

The server remembers **games** and **people**. Every game is saved as it is played and nothing is erased when a new
game starts. Derived statistics are not stored; they are computed from the raw data when asked.

The schema is built by versioned migrations in `db/migrations/NNN_name.sql`, applied at start-up (and by
`npm run migrate`) by `db/migrate.js`. Applied versions are recorded in `schema_migrations`; running it again does
nothing, and several servers starting together wait for each other (advisory lock). Each migration runs in one
transaction. To change the schema, add a new numbered file; never edit one that has been released.

`001_game_history.sql` drops the old one-live-game tables (`users`, `roundsCalls`, `roundsTricks`, `roundsScores`,
`dealer`; agreed, no data worth keeping) and creates the tables below. No code path drops or truncates them: starting a
game only inserts rows (and marks the previous game abandoned). `seed-dev` / `seed-prod` now just run the migrations.
The one thing that can wipe history is the developer script `npm run reset-db` (`db/DBsetup/setup.sql`), which drops and
re-creates the whole **development** database; it is never run by the server.

## Tables

| table | key | what |
|---|---|---|
| `players` | `id`; unique `name_key` | A person. `name` is the spelling used when first created; `name_key` is the name lower-cased, trimmed, with repeated spaces collapsed, so "Ann", " ann " and "ANN" are one player. `created_at`, `updated_at`. No login. |
| `games` | `id` | `status` (`in_progress` / `finished` / `abandoned`), `player_count` (1 to 6), `started_at`, `finished_at` (null until finished; a check ties it to status `finished`), `created_at`, `updated_at`. A partial unique index allows only one `in_progress` game. |
| `game_players` | `(game_id, seat)`; unique `(game_id, player_id)` | Who sat where. `seat` 1..6 is the old `playerN`. `name_as_entered` is the spelling typed for this game. |
| `rounds` | `(game_id, round_no)` | Created with the game: `cards` dealt and `dealer_seat`. Same plan the old dealer table had (cards up to half the deals and back down, the last 0-card deal dropped; the dealer moves one seat per round). |
| `round_entries` | `(game_id, round_no, seat)` | One row per player per round, written when the first value is entered: `calls`, `tricks`, `score` (2 per trick, +10 for an exact call, null until both are known), `calls_at`, `tricks_at`, `created_at`, `updated_at`. |
| `schema_migrations` | `version` | Which migrations were applied, and when. |

Why one `round_entries` table instead of separate calls, tricks and scores tables: they are always read together, a
score only depends on its own row, and a screen that wants one row per round can rebuild it from the game's detail. Foreign keys tie every
row to its game, round and seat.

## Decisions on the open points
- **Abandoned games.** Starting a game (`POST /games`) marks the game still in progress as `abandoned`, in the same transaction. A game that was abandoned and is later completed through the id endpoints becomes `finished` (it is true that all its rounds are played). To keep games `in_progress` instead, delete the `UPDATE games SET status = 'abandoned'` statement in `createGame` (`gameRepo.js`); the unique index would then need to go too.
- **Renaming a player** is allowed (`PATCH /players/:id`), with the same case-insensitive uniqueness; a clash answers 409.
- **Finished** means every player has a call and tricks in every round. Marked inside the write that completes it (`finished_at = now()`).

## Endpoints
There is no "current game": every request names its game by id (`GET /games` lists them, newest first, so the one in progress is the newest unless it finished). The one-live-game endpoints of earlier versions (`/users`, `/dealer`, `/call`, `/trick`, `/calls`, `/tricks`, `/scores`, `/stats/:player`) are gone and answer 404.

All answers are JSON. Errors are `{msg}` with 400 (bad id or body), 404 (not found) or 409 (name taken). Ids in paths are whole numbers.

| endpoint | what |
|---|---|
| `GET /players` | `[{id, name, createdAt, updatedAt, gamesPlayed}]`, by name. For the drop-down. |
| `POST /players` `{name}` | 201 with the new player, or 200 with the player that already has that name. Players always carry `gamesPlayed`. |
| `GET /players/:id`, `PATCH /players/:id` `{name}` | One player; rename (409 when another player uses the name; changing only the case is fine). |
| `GET /players/:id/games` | That player's games, same shape as `GET /games`. |
| `GET /games?limit=&offset=&status=` | `{total, limit, offset, games: [{id, status, startedAt, finishedAt, playerCount, roundsPlayed, totalRounds, players: [{seat, playerId, name, totalScore}]}]}`, newest first. `limit` 1..100 (default 20). |
| `GET /games/:id/stats` | The same numbers for every player: `{gameId, status, players: [<the per-player object above>, ...]}`. |
| `GET /games/:id` | Everything: `{id, status, startedAt, finishedAt, updatedAt, playerCount, players: [{seat, playerId, name, nameInGame, totalScore}], rounds: [{roundNo, cards, dealerSeat, entries: [{seat, calls, tricks, score, callsAt, tricksAt}]}]}` (an entry for every seat, nulls where nothing is entered yet). |
| `POST /games` `{players: [id or "name", ...], firstToDeal?}` | Creates a game (the previous in-progress game is abandoned) and returns it as `GET /games/:id` does (201). |
| `POST /games/:id/call`, `/trick` | Same body as `/call` and `/trick` (`playerN` is the seat), for any game, so past games can be corrected. Answers `{gameId, roundNo, seat, calls, tricks, score, gameStatus}`; the score is recalculated and the game is marked finished when this write completes it. |
| `GET /games/:id/players/:playerId/stats` | One player's numbers, computed on request from the entries: `{gameId, seat, playerId, name, roundsPlayed, totalScore, exactCalls, overCalls, underCalls, totalCalled, totalTricks, confusion}` where `confusion` is `{accuracy, precision[], recall[], F1Score[]}` (a 0/0 value is `null` in JSON) or `null` when the player has no completed round. Only rounds with both a call and the tricks count. |

## Safety
- Every write is a transaction that first locks the game's row, so simultaneous writes queue in the database; creating a game takes an advisory lock. No check-then-insert races.
- All values and ids are query parameters; column names come from fixed lists. Every route is wrapped (`asyncHandler`), so a failure becomes an error response; `unhandledRejection` is only logged.

## Player pages, deleting, anonymising and editing a round
Own file: `historyRoutes.js` (mounted by one line in `app.js`) and `historyRepo.js`. Errors are `{msg}` as above (409 means
"refused because of the state of the data").

| endpoint | what |
|---|---|
| `GET /player-stats` | Every player: `{id, name, anonymised, gamesPlayed, finishedGames, wins, averageScore, best, worst}`, most games first. |
| `GET /career-games` | Read-only (`careerRoutes.js`): every game, any status, in the order played (`started_at`, then id), each in the shape of `GET /games/:id` (all rounds, an entry for every seat, nulls where nothing is entered). Three queries whatever the size, everything in one answer by design (no paging). The Statistics hub, career pages and medals count from it; only finished games count there. |
| `GET /players/:id/stats` | The same for one player (`playerId` instead of `id`). Wins, average, best and worst count **finished games only**, from the raw rows; `gamesPlayed` counts every game the player sat in. A tie for first is a win for each. `averageScore` has one decimal; `best`/`worst` are `{gameId, score}` (newest game on a tie); all null without a finished game. |
| `DELETE /games/:id` | Deletes the game, its rounds, entries and seats in one transaction. 409 for the game in progress (abandon it first), 404 unknown. |
| `POST /players/:id/anonymise` | Renames the player `Former player <id>` (also the name kept for each of their games); every game and score stays and the old name is free again. 409 when already anonymised. Returns `{id, name, gamesKept}`. |
| `GET /players/:id/delete-impact` | `{playerId, games, inProgress}`: how many games deleting the player would delete, for the confirmation. |
| `DELETE /players/:id?confirmGames=N` | Deletes the player and every game they sat in (for everybody in it), in one transaction. `confirmGames` must equal the number of games that go (omit it for a player with none); a missing or stale number is a 409 naming the real one. 409 too while the player is in the game being played. |
| `PUT /games/:id/rounds/:roundNo` `{entries: [{seat, calls, tricks}, ...]}` | Replaces one round in one write, one entry per seat (a number, or null for "not entered"). Same rules as live play, judged once a column is complete: every number 0 to the cards dealt; calls must not add up to the cards; tricks must add up to the cards. Refused as a whole (400) saving nothing; a new round needs the one before it started. Scores are worked out by the server. Returns the game as `GET /games/:id`. |
| `DELETE /games/:id/rounds/:roundNo` | Clears every call and tricks number of any round (leaving a gap). Returns the game. |
| `PUT /games/:id/seats/:seat` `{playerId}` | Points a seat at another existing player (409 when that player already sits in the game); the game's name for the seat follows. Dealer swapping is not offered. |

**Finished is derived.** Every write above re-checks it from the rows: a game with every call and tricks number in every round is
`finished` (`finished_at` set); a finished game that lost a number becomes `abandoned` (`finished_at` cleared) so it can be resumed
and the one-game-in-progress rule is never broken. An anonymised player is recognised by the name `Former player <n>`.
