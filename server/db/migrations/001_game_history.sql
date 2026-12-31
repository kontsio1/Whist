-- Game history: people and games are remembered, nothing is wiped when a new game starts.
-- Replaces the old one-live-game wide tables (one column per player, no game id). Their data is dropped on purpose
-- (agreed: there is no data worth keeping yet). No later migration or code path drops the tables created here.

DROP TABLE IF EXISTS roundsscores;
DROP TABLE IF EXISTS roundscalls;
DROP TABLE IF EXISTS roundstricks;
DROP TABLE IF EXISTS dealer;
DROP TABLE IF EXISTS users;

-- A person. Unique by name ignoring case, surrounding and repeated spaces (name_key); name keeps the spelling the
-- player was first created with. No login or account.
CREATE TABLE IF NOT EXISTS players (
    id         SERIAL PRIMARY KEY,
    name       TEXT        NOT NULL CHECK (length(name) > 0),
    name_key   TEXT        NOT NULL UNIQUE CHECK (length(name_key) > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per game. status: in_progress | finished | abandoned (a newer game was started first).
CREATE TABLE IF NOT EXISTS games (
    id           SERIAL PRIMARY KEY,
    status       TEXT        NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'finished', 'abandoned')),
    player_count INT         NOT NULL CHECK (player_count BETWEEN 1 AND 6),
    started_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at  TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((status = 'finished') = (finished_at IS NOT NULL))
);
-- At most one game in progress; starting a game abandons the previous one in the same transaction.
CREATE UNIQUE INDEX IF NOT EXISTS games_one_in_progress ON games ((true)) WHERE status = 'in_progress';

-- Who sat where. seat 1..6 is the old "playerN" number.
-- name_as_entered is the spelling typed for this game, which the existing /users endpoint keeps returning.
CREATE TABLE IF NOT EXISTS game_players (
    game_id         INT  NOT NULL REFERENCES games (id),
    seat            INT  NOT NULL CHECK (seat BETWEEN 1 AND 6),
    player_id       INT  NOT NULL REFERENCES players (id),
    name_as_entered TEXT NOT NULL,
    PRIMARY KEY (game_id, seat),
    UNIQUE (game_id, player_id)
);
CREATE INDEX IF NOT EXISTS game_players_player_idx ON game_players (player_id);

-- The rounds of a game, created with the game: cards dealt and who deals.
CREATE TABLE IF NOT EXISTS rounds (
    game_id     INT         NOT NULL REFERENCES games (id),
    round_no    INT         NOT NULL CHECK (round_no >= 1),
    cards       INT         NOT NULL CHECK (cards >= 0),
    dealer_seat INT         NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (game_id, round_no),
    FOREIGN KEY (game_id, dealer_seat) REFERENCES game_players (game_id, seat)
);

-- One row per player per round, written as soon as a call or the tricks are entered.
-- score is derived (2 per trick, +10 for an exact call, null until both are known) but stored so the history is
-- readable without recomputing.
CREATE TABLE IF NOT EXISTS round_entries (
    game_id    INT         NOT NULL,
    round_no   INT         NOT NULL,
    seat       INT         NOT NULL,
    calls      INT CHECK (calls >= 0),
    tricks     INT CHECK (tricks >= 0),
    score      INT,
    calls_at   TIMESTAMPTZ,
    tricks_at  TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (game_id, round_no, seat),
    FOREIGN KEY (game_id, round_no) REFERENCES rounds (game_id, round_no),
    FOREIGN KEY (game_id, seat) REFERENCES game_players (game_id, seat)
);
