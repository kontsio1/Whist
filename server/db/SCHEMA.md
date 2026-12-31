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
| `game_players` | `(game_id, seat)`; unique `(game_id, player_id)` | Who sat where. `seat` 1..6 is the old `playerN`. `name_as_entered` is the spelling typed for this game, which `/users` keeps returning. |
| `rounds` | `(game_id, round_no)` | Created with the game: `cards` dealt and `dealer_seat`. Same plan the old dealer table had (cards up to half the deals and back down, the last 0-card deal dropped; the dealer moves one seat per round). |
| `round_entries` | `(game_id, round_no, seat)` | One row per player per round, written when the first value is entered: `calls`, `tricks`, `score` (2 per trick, +10 for an exact call, null until both are known), `calls_at`, `tricks_at`, `created_at`, `updated_at`. |
| `schema_migrations` | `version` | Which migrations were applied, and when. |

Why one `round_entries` table instead of separate calls, tricks and scores tables: they are always read together, a
score only depends on its own row, and the existing wide shapes are easy to rebuild from it. Foreign keys tie every
row to its game, round and seat.

## Decisions on the open points
- **Abandoned games.** Starting a game (`POST /users` or `POST /games`) marks the game still in progress as `abandoned`, in the same transaction. A game that was abandoned and is later completed through the id endpoints becomes `finished` (it is true that all its rounds are played). To keep games `in_progress` instead, delete the `UPDATE games SET status = 'abandoned'` statement in `createGame` (`gameRepo.js`); the unique index would then need to go too.
- **Renaming a player** is allowed (`PATCH /players/:id`), with the same case-insensitive uniqueness; a clash answers 409.
- **Finished** means every player has a call and tricks in every round. Marked inside the write that completes it (`finished_at = now()`).

## "The current game" (existing endpoints)
The existing endpoints send no game id. They work on the latest game that is `in_progress`; when none is (for example
right after the last round of a finished game), on the latest game, so a finished game's results stay visible.

## Existing endpoints (request and response shapes unchanged)
| endpoint | notes |
|---|---|
| `POST /users` `[{username}]` | Starts a game: players re-used by name (any case or spacing), previous game abandoned, rounds created with player 1 dealing. Returns the names as sent. Answers 400 for a body that is not a list, a blank name, more than 6 players, or two players with the same name. An empty list does nothing. |
| `GET /users` | `[{id, username}]`: `id` is the seat 1..n, `username` the name as typed for this game. An empty list when there is no game. |
| `GET /dealer`, `POST /dealer` `{firstToDeal}` | `[{roundno, cards, dealerplayer}]` (`dealerplayer` is text, as before). POST changes who deals first for the current game, answers `"Dealer Updated"`. |
| `POST /call`, `POST /trick` `{roundNo, playerN: value}` | Writes one value and the player's score. A value is a whole number from 0 to 1000 (400 otherwise). A round can be written when the previous round has a value of that kind, any earlier round can be corrected (400 `Not a valid round` otherwise). 400 for a bad player key, round or value. |
| `GET /calls`, `/tricks`, `/scores` | `[{roundno, player1..playerN}]`, one row per round that has a value of that kind (scores: has both kinds); `null` where a value is missing. Empty list when there is no game. |
| `GET /stats/:player` | The confusion-matrix numbers for the player with that name in the current game, computed the same way as before. |

Two behaviours changed on purpose: an unknown path now answers 404 (it answered 500 for GET), and a malformed JSON body
answers 400. Skipped rounds keep answering 400 as in the previous fix.

## New endpoints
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
| `POST /games` `{players: [id or "name", ...], firstToDeal?}` | Creates a game like `POST /users` does (previous in-progress game abandoned) and returns it as `GET /games/:id` does (201). |
| `POST /games/:id/call`, `/trick` | Same body as `/call` and `/trick` (`playerN` is the seat), for any game, so past games can be corrected. Answers `{gameId, roundNo, seat, calls, tricks, score, gameStatus}`; the score is recalculated and the game is marked finished when this write completes it. |
| `GET /games/:id/players/:playerId/stats` | One player's numbers, computed on request from the entries: `{gameId, seat, playerId, name, roundsPlayed, totalScore, exactCalls, overCalls, underCalls, totalCalled, totalTricks, confusion}` where `confusion` is `{accuracy, precision[], recall[], F1Score[]}` (a 0/0 value is `null` in JSON) or `null` when the player has no completed round. Only rounds with both a call and the tricks count. |

## Safety
- Every write is a transaction that first locks the game's row, so simultaneous writes queue in the database; creating a game takes an advisory lock. No check-then-insert races.
- All values and ids are query parameters; column names come from fixed lists. Every route is wrapped (`asyncHandler`), so a failure becomes an error response; `unhandledRejection` is only logged.
