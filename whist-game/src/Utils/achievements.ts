import {GameRows} from "./gamesApi";
import {MEDALS, MedalId, medalProgress} from "./medals";

// Which medals a change in the games has just earned. The popup uses only this and the three names part B exports
// (MEDALS, medalProgress, medalsEarned).

export interface MedalEvent {
    /** Stable for one achievement (game, player, medal, tier): the popup shows a key once. */
    key: string
    gameId: number
    playerId: number
    /** 0-based seat in the game the medal was earned in. */
    seat: number
    name: string
    medal: MedalId
    tier: 1 | 2 | 3
    /** The number the tier asks for ("5 exact calls in a row"). */
    threshold: number
}

/** When a medal is known: while a game is played (as its rounds are completed), or only once the game has finished. */
export const MEDAL_MOMENT: Record<MedalId, 'game' | 'end'> = {
    champion: 'end', comeback: 'end', woodenSpoon: 'end', regular: 'end',
    sharpshooter: 'game', lionheart: 'game', zen: 'game', highRoller: 'game', soClose: 'game',
}

const complete = (row: Record<string, unknown> | undefined, seats: number[]) => !!row && seats.every((s) => typeof row[`player${s}`] === 'number')

const decided = new WeakMap<GameRows, GameRows>() // games are not changed after they are built, so this is kept per object
const decidedOf = (game: GameRows) => {
    let d = decided.get(game)
    if (!d) decided.set(game, d = decidedRounds(game))
    return d
}
// the tiers a player held in a list of games (a game screen asks with the same `before` list on every pick)
const tiersBefore = new WeakMap<GameRows[], Map<number, Map<MedalId, number>>>()
const tiersOf = (before: GameRows[], playerId: number) => {
    let byPlayer = tiersBefore.get(before)
    if (!byPlayer) tiersBefore.set(before, byPlayer = new Map())
    let tiers = byPlayer.get(playerId)
    if (!tiers) byPlayer.set(playerId, tiers = new Map(medalProgress(playerId, before.map(decidedOf), {live: true}).map((m) => [m.id, m.tier])))
    return tiers
}

/** The game as far as it is decided: a round counts once every player has a call and a tricks number (all the tricks are in). */
export const decidedRounds = (game: GameRows): GameRows => {
    const seats = game.playerIds.map((_, i) => i + 1)
    const ok = (list: object[], roundno: number) => complete(list.find((r) => (r as { roundno: number }).roundno === roundno) as Record<string, unknown> | undefined, seats)
    const done = new Set(game.tricks.filter((r) => ok(game.calls, r.roundno) && ok(game.tricks, r.roundno)).map((r) => r.roundno))
    const keep = <T extends { roundno: number }>(list: T[]) => list.filter((r) => done.has(r.roundno))
    return {...game, calls: keep(game.calls), tricks: keep(game.tricks), scores: keep(game.scores)}
}

/** The medals that `after` holds and `before` did not, for the players of the games that changed (the highest new tier
 *  of each medal). Rounds not yet decided do not count, so a medal comes once a round is complete, and goes again when
 *  a correction or a failed save takes the round back. The game being played counts as it stands (`live`). */
export const newMedals = (before: GameRows[], after: GameRows[]): MedalEvent[] => {
    // the games are told apart by object: only the game being played is a new object on a pick
    const was = new Map(before.map((g) => [g.gameId, g]))
    const changed = after.filter((g) => was.get(g.gameId) !== g)
    if (changed.length === 0) return []
    const a = after.map(decidedOf)
    const events: MedalEvent[] = []
    for (const game of changed) {
        game.playerIds.forEach((playerId, seat) => {
            const old = tiersOf(before, playerId)
            for (const m of medalProgress(playerId, a, {live: true})) {
                if (m.tier <= (old.get(m.id) ?? 0) || m.tier === 0) continue
                const tier = m.tier as 1 | 2 | 3
                events.push({
                    key: `${game.gameId}:${playerId}:${m.id}:${tier}`, gameId: game.gameId, playerId, seat, name: game.names[seat] ?? '',
                    medal: m.id, tier, threshold: MEDALS.find((d) => d.id === m.id)?.thresholds[tier - 1] ?? 0
                })
            }
        })
    }
    const seen = new Set<string>()
    return events.filter((e) => !seen.has(e.key) && seen.add(e.key)).sort((x, y) => x.seat - y.seat)
}

export const gameMedals = (events: MedalEvent[]) => events.filter((e) => MEDAL_MOMENT[e.medal] === 'game')
export const endMedals = (events: MedalEvent[]) => events.filter((e) => MEDAL_MOMENT[e.medal] === 'end')
