// A known set of games for the statistics tests (test helper, not used by the app). Three players, Ann (id 1), Ben (2)
// and Cat (3), over five games: three finished (two of them with only two players, one with a tie for first), one
// abandoned and one in progress, which must never count.
import {GameRows, GameStatus} from "./gamesApi";
import {scoreFor} from "./gameStats";

export type Spec = [cards: number, dealerSeat: number, calls: (number | null)[], tricks: (number | null)[]]

export const makeGame = (gameId: number, status: GameStatus, playerIds: number[], rounds: Spec[]): GameRows => {
    const names = playerIds.map(id => ['', 'Ann', 'Ben', 'Cat'][id])
    const wide = (roundno: number, values: (number | null)[]) => ({roundno, ...Object.fromEntries(values.map((v, i) => [`player${i + 1}`, v]))})
    const rowsWhere = (keep: (s: Spec) => boolean, pick: (s: Spec, roundno: number) => (number | null)[]) =>
        rounds.flatMap((s, i) => keep(s) ? [wide(i + 1, pick(s, i + 1))] : [])
    return {
        gameId, status, playerIds, names,
        dealers: rounds.map(([cards, dealer], i) => ({roundno: i + 1, cards, dealerplayer: String(dealer)})),
        calls: rowsWhere(s => s[2].some(v => v !== null), s => s[2]) as unknown as GameRows['calls'],
        tricks: rowsWhere(s => s[3].some(v => v !== null), s => s[3]) as unknown as GameRows['tricks'],
        scores: rowsWhere(s => s[2].some(v => v !== null) && s[3].some(v => v !== null),
            s => s[2].map((c, i) => c === null || s[3][i] === null ? null : scoreFor(c, s[3][i]!))) as unknown as GameRows['scores'],
    }
}

/** Ann 18, Ben 24: Ben wins. */
export const G1 = makeGame(1, 'finished', [1, 2], [[1, 1, [1, 0], [1, 0]], [2, 2, [1, 0], [2, 0]], [3, 1, [2, 0], [1, 2]]])
/** Ann 34, Ben 34, Cat 14: Ann and Ben tie for first. */
export const G2 = makeGame(2, 'finished', [1, 2, 3], [[1, 3, [1, 0, 0], [1, 0, 0]], [2, 1, [0, 1, 0], [0, 1, 1]], [3, 2, [1, 1, 0], [1, 1, 1]]])
/** Ann 16, Cat 10: Ann wins. */
export const G3 = makeGame(3, 'finished', [1, 3], [[1, 2, [0, 1], [1, 0]], [2, 1, [2, 0], [2, 0]]])
/** Abandoned after one round: does not count. */
export const G4 = makeGame(4, 'abandoned', [1, 2], [[1, 1, [1, 1], [1, 0]]])
/** In progress, calls only in round 1: does not count. */
export const G5 = makeGame(5, 'in_progress', [2, 3], [[1, 1, [1, 0], [null, null]]])

export const ALL: GameRows[] = [G1, G2, G3, G4, G5]
